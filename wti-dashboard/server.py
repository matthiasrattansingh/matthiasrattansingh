#!/usr/bin/env python3
"""Kalshi daily WTI implied distribution vs WTI futures spot - live dashboard.

Standard library only: run `python3 server.py` and open http://127.0.0.1:8765.
"""
from __future__ import annotations

import argparse
import json
import logging
import os
import re
import socket
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone
from datetime import time as dtime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from zoneinfo import ZoneInfo

ET = ZoneInfo("America/New_York")
SETTLE_ET = dtime(14, 30)  # 2:30 PM ET == 1:30 PM CT
MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"]

KALSHI_URL = "https://api.elections.kalshi.com/trade-api/v2/markets"
YAHOO_URL = "https://query1.finance.yahoo.com/v8/finance/chart/CL=F?interval=1d&range=1d"
BROWSER_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0 Safari/537.36"
)

KALSHI_MIN_POLL_S = 30      # never poll Kalshi faster than this
KALSHI_MIN_GAP_S = 2.0      # minimum spacing between any two Kalshi requests
MAX_BACKOFF_S = 900         # cap for exponential backoff on errors
SETTLE_RECHECK_S = 600      # how often to re-ask Kalshi for a not-yet-final settle

ROOT = os.path.dirname(os.path.abspath(__file__))
WEB_DIR = os.path.join(ROOT, "web")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

log = logging.getLogger("wti")


# --------------------------------------------------------------------------- dates

def event_ticker(d: date) -> str:
    return f"KXWTI-{d:%y}{MONTHS[d.month - 1]}{d:%d}14"


def next_weekday(d: date) -> date:
    d += timedelta(days=1)
    while d.weekday() >= 5:
        d += timedelta(days=1)
    return d


def target_event_date(now: datetime | None = None) -> date:
    """Today's event until the 2:30 PM ET settle, then the next trading day's."""
    now = (now or datetime.now(timezone.utc)).astimezone(ET)
    d = now.date()
    if d.weekday() >= 5 or now.time() >= SETTLE_ET:
        d = next_weekday(d)
    return d


def settle_epoch_ms(d: date) -> int:
    return int(datetime.combine(d, SETTLE_ET, tzinfo=ET).timestamp() * 1000)


# --------------------------------------------------------------------------- math

def _f(x, default=0.0) -> float:
    try:
        return float(x)
    except (TypeError, ValueError):
        return default


def build_ladder(markets: list[dict]) -> list[dict]:
    rows = []
    for m in markets:
        if m.get("floor_strike") is None:
            continue
        bid, ask = _f(m.get("yes_bid_dollars")), _f(m.get("yes_ask_dollars"))
        rows.append({
            "ticker": m.get("ticker"),
            "strike": _f(m["floor_strike"]),
            "bid": bid,
            "ask": ask,
            "p": (bid + ask) / 2.0,
            "volume": _f(m.get("volume_fp")),
            "oi": _f(m.get("open_interest_fp")),
        })
    rows.sort(key=lambda r: r["strike"])
    for a, b in zip(rows, rows[1:]):
        a["drop"] = a["p"] - b["p"]   # P(strike_a < settle <= strike_b)
    if rows:
        rows[-1]["drop"] = None
    return rows


def compute_stats(ladder: list[dict]) -> dict:
    if not ladder:
        return {}
    strikes = [r["strike"] for r in ladder]
    ps = [r["p"] for r in ladder]

    mean = strikes[0] + 0.50 * sum(ps)

    median = None
    median_note = None
    for i in range(len(ps) - 1):
        if ps[i] >= 0.5 > ps[i + 1]:
            frac = (ps[i] - 0.5) / (ps[i] - ps[i + 1])
            median = strikes[i] + frac * (strikes[i + 1] - strikes[i])
            break
    if median is None:
        median_note = "above top strike" if ps[-1] >= 0.5 else "below bottom strike"

    band_low = band_high = band_prob = None
    if len(ladder) >= 2:
        i = max(range(len(ps) - 1), key=lambda k: ps[k] - ps[k + 1])
        band_low, band_high, band_prob = strikes[i], strikes[i + 1], ps[i] - ps[i + 1]

    return {
        "mean": round(mean, 4),
        "median": None if median is None else round(median, 4),
        "median_note": median_note,
        "band_low": band_low,
        "band_high": band_high,
        "band_prob": None if band_prob is None else round(band_prob, 4),
        "n_strikes": len(ladder),
    }


# --------------------------------------------------------------------------- fetching

class Fetcher:
    def __init__(self, timeout: float = 15.0):
        self.timeout = timeout
        self._kalshi_lock = threading.Lock()
        self._kalshi_last = 0.0

    def _get_json(self, url: str, headers: dict | None = None) -> dict:
        req = urllib.request.Request(url, headers={"Accept": "application/json", **(headers or {})})
        with urllib.request.urlopen(req, timeout=self.timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))

    def kalshi_markets(self, ticker: str) -> list[dict]:
        with self._kalshi_lock:  # serialize + space out every Kalshi request
            wait = self._kalshi_last + KALSHI_MIN_GAP_S - time.monotonic()
            if wait > 0:
                time.sleep(wait)
            try:
                q = urllib.parse.urlencode({"event_ticker": ticker, "limit": 100})
                data = self._get_json(f"{KALSHI_URL}?{q}", {"User-Agent": "wti-dashboard/1.0"})
            finally:
                self._kalshi_last = time.monotonic()
        return data.get("markets") or []

    def spot(self) -> tuple[float, int | None]:
        data = self._get_json(YAHOO_URL, {"User-Agent": BROWSER_UA})
        meta = data["chart"]["result"][0]["meta"]
        price = meta.get("regularMarketPrice")
        if price is None:
            raise ValueError("regularMarketPrice missing")
        t = meta.get("regularMarketTime")
        return float(price), (int(t) * 1000 if t else None)


# --------------------------------------------------------------------------- storage

class Store:
    def __init__(self, data_dir: str):
        self.data_dir = data_dir
        self.hist_dir = os.path.join(data_dir, "history")
        self.ladder_dir = os.path.join(data_dir, "ladders")
        self.settle_path = os.path.join(data_dir, "settles.json")
        os.makedirs(self.hist_dir, exist_ok=True)
        os.makedirs(self.ladder_dir, exist_ok=True)
        self._lock = threading.Lock()
        self.settles: dict[str, dict] = {}
        if os.path.exists(self.settle_path):
            try:
                with open(self.settle_path) as fh:
                    self.settles = json.load(fh)
            except (OSError, ValueError):
                log.warning("could not read %s; starting fresh", self.settle_path)

    def append(self, d: date, row: dict) -> None:
        path = os.path.join(self.hist_dir, f"{d.isoformat()}.jsonl")
        with self._lock, open(path, "a") as fh:
            fh.write(json.dumps(row, separators=(",", ":")) + "\n")

    def save_ladder(self, d: date, payload: dict) -> None:
        path = os.path.join(self.ladder_dir, f"{d.isoformat()}.json")
        tmp = path + ".tmp"
        with open(tmp, "w") as fh:
            json.dump(payload, fh)
        os.replace(tmp, path)

    def load_ladder(self, ds: str) -> dict | None:
        path = os.path.join(self.ladder_dir, f"{ds}.json")
        try:
            with open(path) as fh:
                return json.load(fh)
        except (OSError, ValueError):
            return None

    def history(self, ds: str) -> list[dict]:
        path = os.path.join(self.hist_dir, f"{ds}.jsonl")
        rows = []
        try:
            with open(path) as fh:
                for line in fh:
                    line = line.strip()
                    if line:
                        try:
                            rows.append(json.loads(line))
                        except ValueError:
                            continue  # tolerate a torn last line
        except OSError:
            pass
        return rows

    def dates(self) -> list[str]:
        out = [f[:-6] for f in os.listdir(self.hist_dir) if f.endswith(".jsonl") and DATE_RE.match(f[:-6])]
        return sorted(out, reverse=True)

    def set_settle(self, ds: str, info: dict) -> None:
        with self._lock:
            self.settles[ds] = info
            tmp = self.settle_path + ".tmp"
            with open(tmp, "w") as fh:
                json.dump(self.settles, fh, indent=1, sort_keys=True)
            os.replace(tmp, self.settle_path)


# --------------------------------------------------------------------------- poller

class Poller(threading.Thread):
    def __init__(self, store: Store, fetcher: Fetcher, interval: float):
        super().__init__(daemon=True, name="poller")
        self.store = store
        self.fetcher = fetcher
        self.interval = max(float(interval), KALSHI_MIN_POLL_S)
        self.lock = threading.Lock()
        self.stop_event = threading.Event()
        self.k_fail = 0
        self.s_fail = 0
        self.k_next = 0.0
        self.s_next = 0.0
        self._settle_checked: dict[str, float] = {}
        self.state: dict = {
            "status": "starting",
            "event": None, "event_date": None, "settle_ts": None,
            "stats": {}, "ladder": [],
            "spot": None, "spot_ts": None, "spot_fetched_at": None, "spot_error": None,
            "kalshi_fetched_at": None, "kalshi_error": None, "kalshi_attempt_at": None,
            "last_poll": None, "next_poll": None, "poll_interval": self.interval,
            "message": "Waiting for first poll...",
        }

    # -- helpers
    def _backoff(self, fails: int) -> float:
        return min(self.interval * (2 ** max(fails - 1, 0)), MAX_BACKOFF_S) if fails else self.interval

    def snapshot(self) -> dict:
        with self.lock:
            st = json.loads(json.dumps(self.state))
        now = time.time() * 1000
        stale_after = self.interval * 2.5 * 1000
        st["kalshi_stale"] = bool(st["kalshi_error"]) or not st["kalshi_fetched_at"] or now - st["kalshi_fetched_at"] > stale_after
        st["spot_stale"] = bool(st["spot_error"]) or not st["spot_fetched_at"] or now - st["spot_fetched_at"] > stale_after
        st["server_time"] = int(now)
        return st

    # -- one poll of each due source
    def poll_spot(self) -> None:
        try:
            price, mkt_ts = self.fetcher.spot()
            with self.lock:
                self.state.update(spot=price, spot_ts=mkt_ts, spot_fetched_at=int(time.time() * 1000), spot_error=None)
            self.s_fail = 0
        except Exception as exc:  # noqa: BLE001 - never let a poll crash the loop
            self.s_fail += 1
            with self.lock:
                self.state["spot_error"] = f"{type(exc).__name__}: {exc}"
            log.warning("spot poll failed (%d): %s", self.s_fail, exc)
        self.s_next = time.monotonic() + self._backoff(self.s_fail)

    def poll_kalshi(self) -> bool:
        """Returns True when a fresh ladder was obtained."""
        now_ms = int(time.time() * 1000)
        d = target_event_date()
        tried = []
        markets: list[dict] = []
        try:
            # Today's/next event; if it is empty (exchange holiday) look one trading day further.
            for _ in range(2):
                ticker = event_ticker(d)
                tried.append(ticker)
                markets = self.fetcher.kalshi_markets(ticker)
                if markets:
                    break
                d = next_weekday(d)
            self.k_fail = 0
        except Exception as exc:  # noqa: BLE001
            self.k_fail += 1
            with self.lock:
                self.state.update(kalshi_error=f"{type(exc).__name__}: {exc}", kalshi_attempt_at=now_ms)
            log.warning("kalshi poll failed (%d): %s", self.k_fail, exc)
            self.k_next = time.monotonic() + self._backoff(self.k_fail)
            return False

        self.k_next = time.monotonic() + self.interval
        if not markets:
            with self.lock:
                self.state.update(
                    status="no_event", event=tried[0], event_date=target_event_date().isoformat(),
                    settle_ts=settle_epoch_ms(target_event_date()), stats={}, ladder=[],
                    kalshi_error=None, kalshi_attempt_at=now_ms, kalshi_fetched_at=now_ms,
                    message=f"No Kalshi WTI event listed yet ({', '.join(tried)}). "
                            "Normal on weekends/holidays; will keep checking.",
                )
            return False

        ladder = build_ladder(markets)
        stats = compute_stats(ladder)
        with self.lock:
            self.state.update(
                status="ok", event=event_ticker(d), event_date=d.isoformat(), settle_ts=settle_epoch_ms(d),
                stats=stats, ladder=ladder, kalshi_error=None, kalshi_attempt_at=now_ms,
                kalshi_fetched_at=now_ms, message=None,
            )
        return True

    def record(self) -> dict | None:
        with self.lock:
            st = self.state
            if st["status"] != "ok" or not st["stats"]:
                return None
            stats = st["stats"]
            spot = st["spot"]
            spot_stale = bool(st["spot_error"])
            mean = stats["mean"]
            row = {
                "ts": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                "t": int(time.time() * 1000),
                "event": st["event"],
                "spot": spot,
                "spot_stale": spot_stale,
                "mean": mean,
                "median": stats["median"],
                "band_low": stats["band_low"],
                "band_high": stats["band_high"],
                "band_prob": stats["band_prob"],
                "gap": None if spot is None else round(mean - spot, 4),
            }
            d = date.fromisoformat(st["event_date"])
            ladder_payload = {"event": st["event"], "t": row["t"], "ladder": st["ladder"], "stats": stats}
        self.store.append(d, row)
        self.store.save_ladder(d, ladder_payload)
        return row

    def check_one_settle(self) -> None:
        """Look up the actual settle for at most one past date that lacks it."""
        current = self.state.get("event_date")
        for ds in self.store.dates():
            if ds == current or self.store.settles.get(ds, {}).get("final"):
                continue
            if time.monotonic() - self._settle_checked.get(ds, -1e9) < SETTLE_RECHECK_S:
                continue
            self._settle_checked[ds] = time.monotonic()
            try:
                markets = self.fetcher.kalshi_markets(event_ticker(date.fromisoformat(ds)))
            except Exception as exc:  # noqa: BLE001
                log.info("settle lookup for %s failed: %s", ds, exc)
                return
            vals = {m.get("expiration_value") for m in markets if m.get("expiration_value")}
            statuses = {m.get("status") for m in markets}
            if vals:
                v = _f(sorted(vals)[0], None)
                final = statuses <= {"finalized", "settled"}
                self.store.set_settle(ds, {"settle": v, "final": final})
                log.info("settle for %s: %s (final=%s)", ds, v, final)
            return

    def poll_once(self) -> dict | None:
        mono = time.monotonic()
        row = None
        if mono >= self.s_next:
            self.poll_spot()
        if mono >= self.k_next:
            if self.poll_kalshi():
                row = self.record()
            self.check_one_settle()
        with self.lock:
            self.state["last_poll"] = int(time.time() * 1000)
            nxt = min(self.s_next, self.k_next) - time.monotonic()
            self.state["next_poll"] = int(time.time() * 1000 + max(nxt, 0) * 1000)
        return row

    def run(self) -> None:
        while not self.stop_event.is_set():
            try:
                row = self.poll_once()
                if row:
                    log.info("poll %s spot=%s mean=%.3f median=%s band=%s-%s (%.0f%%) gap=%s",
                             row["event"], row["spot"], row["mean"], row["median"], row["band_low"],
                             row["band_high"], (row["band_prob"] or 0) * 100, row["gap"])
            except Exception:  # noqa: BLE001 - belt and braces
                log.exception("unexpected poll error")
                self.k_next = time.monotonic() + self.interval
                self.s_next = time.monotonic() + self.interval
            wait = max(1.0, min(self.s_next, self.k_next) - time.monotonic())
            self.stop_event.wait(wait)


# --------------------------------------------------------------------------- http

def make_handler(poller: Poller, store: Store):
    class Handler(SimpleHTTPRequestHandler):
        def __init__(self, *a, **kw):
            super().__init__(*a, directory=WEB_DIR, **kw)

        def log_message(self, fmt, *args):  # quiet access log
            log.debug("http " + fmt, *args)

        def _json(self, obj, code=200):
            body = json.dumps(obj).encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            url = urllib.parse.urlparse(self.path)
            qs = urllib.parse.parse_qs(url.query)
            if url.path == "/api/state":
                return self._json(poller.snapshot())
            if url.path == "/api/dates":
                cur = poller.state.get("event_date")
                ds = store.dates()
                if cur and cur not in ds:
                    ds = [cur] + ds
                return self._json({"current": cur, "dates": [
                    {"date": d, "settle": store.settles.get(d, {}).get("settle"),
                     "final": store.settles.get(d, {}).get("final", False)} for d in ds]})
            if url.path == "/api/history":
                ds = (qs.get("date") or [""])[0]
                if not DATE_RE.match(ds):
                    return self._json({"error": "date must be YYYY-MM-DD"}, 400)
                d = date.fromisoformat(ds)
                s = store.settles.get(ds, {})
                return self._json({
                    "date": ds, "event": event_ticker(d), "settle_ts": settle_epoch_ms(d),
                    "settle": s.get("settle"), "settle_final": s.get("final", False),
                    "rows": store.history(ds), "ladder": store.load_ladder(ds),
                })
            if url.path == "/config.js":  # local mode: use this server's /api, not Supabase
                body = b"window.WTI_CONFIG = null;\n"
                self.send_response(200)
                self.send_header("Content-Type", "application/javascript")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return None
            if url.path.startswith("/api/"):
                return self._json({"error": "not found"}, 404)
            return super().do_GET()

    return Handler


def lan_ip() -> str | None:
    """Best guess at this machine's address on the local network (sends no packets)."""
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("10.255.255.255", 1))
            ip = s.getsockname()[0]
        return None if ip.startswith("127.") else ip
    except OSError:
        return None


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--host", default=os.environ.get("WTI_HOST", "127.0.0.1"))
    ap.add_argument("--port", type=int, default=int(os.environ.get("WTI_PORT", "8765")))
    ap.add_argument("--interval", type=float, default=float(os.environ.get("WTI_INTERVAL", "60")),
                    help=f"poll interval seconds (min {KALSHI_MIN_POLL_S})")
    ap.add_argument("--data-dir", default=os.environ.get("WTI_DATA_DIR", os.path.join(ROOT, "data")))
    ap.add_argument("--lan", action="store_true",
                    help="listen on all interfaces so phones/tablets on the same Wi-Fi can open it")
    ap.add_argument("--once", action="store_true", help="poll once, print the result, and exit")
    ap.add_argument("-v", "--verbose", action="store_true")
    args = ap.parse_args(argv)

    if args.lan:
        args.host = "0.0.0.0"
    logging.basicConfig(level=logging.DEBUG if args.verbose else logging.INFO,
                        format="%(asctime)s %(levelname)s %(message)s", datefmt="%H:%M:%S")
    store = Store(args.data_dir)
    poller = Poller(store, Fetcher(), args.interval)

    if args.once:
        row = poller.poll_once()
        st = poller.snapshot()
        print(json.dumps({"event": st["event"], "status": st["status"], "row": row,
                          "spot_error": st["spot_error"], "kalshi_error": st["kalshi_error"],
                          "message": st["message"]}, indent=2))
        return 0 if row else 1

    poller.start()
    server = ThreadingHTTPServer((args.host, args.port), make_handler(poller, store))
    log.info("history in %s", store.hist_dir)
    log.info("dashboard on this computer: http://127.0.0.1:%d", args.port)
    if args.host in ("0.0.0.0", "::"):
        ip = lan_ip()
        if ip:
            log.info("on your phone (same Wi-Fi):  http://%s:%d", ip, args.port)
        else:
            log.info("on your phone: http://<this computer's local IP>:%d", args.port)
    else:
        log.info("to open it from a phone on the same Wi-Fi, restart with --lan")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        poller.stop_event.set()
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
