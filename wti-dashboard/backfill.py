#!/usr/bin/env python3
"""Rebuild past days of the dashboard from Kalshi + Yahoo history.

For every settled KXWTI daily event, pull 1-minute yes bid/ask candles for every strike over the
event's last trading session (6 PM ET the evening before -> 2:30 PM ET settle), rebuild the ladder
minute by minute, and apply exactly the same math as the live dashboard (server.compute_stats).
Spot comes from Yahoo CL=F at the finest resolution Yahoo still has for that date
(1m: last 7 days, 5m: last 60 days, 60m: last 2 years).

    python3 backfill.py                 # everything Kalshi has
    python3 backfill.py --days 60       # only the last 60 events

Writes data/backfill/minutes.csv (one row per event-minute) and data/backfill/days.csv. Raw API
responses are cached in data/backfill/raw/, so re-runs only fetch what is missing. Standard library
only. Kalshi requests honour its x-ratelimit-* headers and back off on 429.
"""
from __future__ import annotations

import argparse
import bisect
import csv
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from server import BROWSER_UA, ET, compute_stats  # noqa: E402  (same math as the dashboard)

KALSHI = "https://api.elections.kalshi.com/trade-api/v2"
YAHOO = "https://query1.finance.yahoo.com/v8/finance/chart/CL=F"
SESSION_MIN = 20 * 60 + 30          # 6:00 PM ET previous evening -> 2:30 PM ET settle
MAX_CANDLES = 9500                  # Kalshi refuses > 10,000 candles per batch request


class Kalshi:
    """Polite client: >= 1 s between calls, waits out the rate-limit window, backs off on 429."""

    def __init__(self, cache_dir: str):
        self.cache = cache_dir
        os.makedirs(cache_dir, exist_ok=True)
        self.last = 0.0
        self.calls = 0

    def get(self, path: str, cache_key: str | None = None) -> dict:
        if cache_key:
            fp = os.path.join(self.cache, cache_key + ".json")
            if os.path.exists(fp):
                with open(fp) as fh:
                    return json.load(fh)
        delay = 2.0
        for attempt in range(10):
            wait = self.last + 1.0 - time.monotonic()
            if wait > 0:
                time.sleep(wait)
            req = urllib.request.Request(KALSHI + path, headers={"User-Agent": "wti-dashboard-backfill/1.0",
                                                                  "Accept": "application/json"})
            try:
                with urllib.request.urlopen(req, timeout=60) as r:
                    self.last = time.monotonic()
                    self.calls += 1
                    data = json.loads(r.read())
                    rem, cost = r.headers.get("x-ratelimit-remaining"), r.headers.get("x-ratelimit-cost")
                    if rem and cost and float(rem) < 2 * float(cost):
                        time.sleep(float(r.headers.get("x-ratelimit-reset") or 3) + 0.5)
                    break
            except urllib.error.HTTPError as e:
                self.last = time.monotonic()
                if e.code == 429 or e.code >= 500:
                    reset = float(e.headers.get("x-ratelimit-reset") or 0)
                    time.sleep(max(reset + 0.5, delay))
                    delay = min(delay * 2, 60)
                    continue
                raise RuntimeError(f"{e.code} {path}: {e.read()[:300]!r}") from None
        else:
            raise RuntimeError(f"gave up after retries: {path}")
        if cache_key:
            with open(os.path.join(self.cache, cache_key + ".json"), "w") as fh:
                json.dump(data, fh)
        return data


def yahoo_series(interval: str, rng: str) -> tuple[list[int], list[float]]:
    """Bar END times (ms) and closes, so a lookup at time t never sees a bar that closed after t."""
    url = f"{YAHOO}?interval={interval}&range={rng}"
    req = urllib.request.Request(url, headers={"User-Agent": BROWSER_UA})
    with urllib.request.urlopen(req, timeout=60) as r:
        res = json.loads(r.read())["chart"]["result"][0]
    step = {"1m": 60, "5m": 300, "60m": 3600}[interval] * 1000
    out_t, out_c = [], []
    for ts, c in zip(res.get("timestamp") or [], res["indicators"]["quote"][0]["close"]):
        if c is not None:
            out_t.append(ts * 1000 + step)
            out_c.append(float(c))
    return out_t, out_c


class Spot:
    def __init__(self):
        self.series = []  # finest first
        for iv, rg in (("1m", "7d"), ("5m", "60d"), ("60m", "730d")):
            try:
                t, c = yahoo_series(iv, rg)
                self.series.append((iv, t, c, {"1m": 60, "5m": 300, "60m": 3600}[iv] * 1000))
                print(f"  yahoo {iv}: {len(t)} bars from {datetime.fromtimestamp(t[0] / 1000, timezone.utc):%Y-%m-%d}")
            except Exception as exc:  # noqa: BLE001
                print(f"  yahoo {iv} unavailable: {exc}")

    def at(self, t_ms: int):
        for iv, ts, cs, step in self.series:
            if not ts or t_ms < ts[0]:
                continue
            i = bisect.bisect_right(ts, t_ms) - 1
            if i >= 0 and t_ms - ts[i] <= 2 * step:   # fresh enough at this resolution
                return cs[i], iv
        return None, None


EVENT_RE = re.compile(r"KXWTI-\d\d[A-Z]{3}\d\d(14)?")   # daily events: old style and new "...14" style


def _px(d: dict | None):
    """Price from a candle side; live API uses close_dollars, the historical archive uses close."""
    if not d:
        return None
    v = d.get("close_dollars", d.get("close"))
    return None if v is None else float(v)


def event_date(ticker: str):
    # KXWTI-26DEC0314 -> 2026-12-03
    body = ticker.split("-")[1]
    return datetime.strptime(body[:7], "%y%b%d").date()


def candles_for_event(k: Kalshi, ev: str, markets: list[dict], archived: bool) -> dict[str, dict[int, tuple]]:
    close = datetime.fromisoformat(markets[0]["close_time"].replace("Z", "+00:00"))
    end_ts = int(close.timestamp())
    start_ts = end_ts - SESSION_MIN * 60
    per_call = max(1, MAX_CANDLES // (SESSION_MIN + 1))
    tickers = [m["ticker"] for m in markets]
    out: dict[str, dict[int, tuple]] = {}
    if archived:  # Kalshi's historical archive has no batch candle endpoint: one call per strike
        for tk in tickers:
            q = urllib.parse.urlencode({"start_ts": start_ts, "end_ts": end_ts, "period_interval": 1})
            data = k.get(f"/historical/markets/{tk}/candlesticks?{q}", cache_key=f"hcandles_{tk}")
            out[tk] = {int(c["end_period_ts"]): (_px(c.get("yes_bid")), _px(c.get("yes_ask")))
                       for c in data.get("candlesticks", [])}
        return out
    for i in range(0, len(tickers), per_call):
        chunk = tickers[i:i + per_call]
        q = urllib.parse.urlencode({"market_tickers": ",".join(chunk), "start_ts": start_ts,
                                    "end_ts": end_ts, "period_interval": 1})
        data = k.get(f"/markets/candlesticks?{q}", cache_key=f"candles_{ev}_{i // per_call}")
        for m in data.get("markets", []):
            series = {}
            for c in m.get("candlesticks", []):
                series[int(c["end_period_ts"])] = (_px(c.get("yes_bid")), _px(c.get("yes_ask")))
            out[m.get("market_ticker") or m.get("ticker")] = series
    return out


def rebuild_event(ev: str, markets: list[dict], candles: dict, spot: Spot, settle: float | None):
    strikes = {m["ticker"]: float(m["floor_strike"]) for m in markets if m.get("floor_strike") is not None}
    close = datetime.fromisoformat(markets[0]["close_time"].replace("Z", "+00:00"))
    end_ts = int(close.timestamp())
    last: dict[str, tuple] = {}
    rows = []
    for ts in range(end_ts - SESSION_MIN * 60 + 60, end_ts + 1, 60):
        for tk in strikes:
            q = candles.get(tk, {}).get(ts)
            if q is not None:
                b, a = q
                pb, pa = last.get(tk, (None, None))
                last[tk] = (b if b is not None else pb, a if a is not None else pa)
        ladder = []
        for tk, k in strikes.items():
            b, a = last.get(tk, (None, None))
            if b is None and a is None:
                continue
            b = 0.0 if b is None else b      # no bid: nobody pays anything for YES
            a = 1.0 if a is None else a      # no ask: nobody sells YES below $1
            ladder.append({"strike": k, "p": (b + a) / 2})
        if len(ladder) < 0.8 * len(strikes):
            continue                          # not enough of the ladder quoted yet
        ladder.sort(key=lambda r: r["strike"])
        st = compute_stats(ladder)
        sp, res = spot.at(ts * 1000)
        rows.append({
            "t": datetime.fromtimestamp(ts, timezone.utc).isoformat(), "t_ms": ts * 1000,
            "event_date": event_date(ev).isoformat(), "event": ev,
            "mins_to_settle": (end_ts - ts) // 60,
            "mean": st["mean"], "median": st["median"], "band_low": st["band_low"],
            "band_high": st["band_high"], "band_prob": st["band_prob"],
            "spot": sp, "spot_res": res, "gap": None if sp is None else round(st["mean"] - sp, 4),
            "settle": settle,
        })
    return rows


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--days", type=int, default=0, help="only the most recent N settled events (0 = all)")
    ap.add_argument("--since", default=None, help="only events on/after this date, YYYY-MM-DD")
    ap.add_argument("--data-dir", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "data"))
    ap.add_argument("--refresh-events", action="store_true", help="re-list settled events (else cached for 6 h)")
    args = ap.parse_args(argv)

    out_dir = os.path.join(args.data_dir, "backfill")
    k = Kalshi(os.path.join(out_dir, "raw"))
    ev_cache = os.path.join(out_dir, "events.json")
    if args.refresh_events or not os.path.exists(ev_cache) or time.time() - os.path.getmtime(ev_cache) > 6 * 3600:
        evs, cur = [], None
        while True:
            d = k.get("/events?series_ticker=KXWTI&status=settled&limit=200" + (f"&cursor={cur}" if cur else ""))
            evs += d.get("events", [])
            cur = d.get("cursor")
            if not cur or not d.get("events"):
                break
        with open(ev_cache, "w") as fh:
            json.dump(evs, fh)
    with open(ev_cache) as fh:
        evs = json.load(fh)
    tickers = sorted({e["event_ticker"] for e in evs if EVENT_RE.fullmatch(e["event_ticker"])}, key=event_date)
    if args.since:
        tickers = [t for t in tickers if event_date(t).isoformat() >= args.since]
    if args.days:
        tickers = tickers[-args.days:]
    cutoff = k.get("/historical/cutoff").get("market_settled_ts")
    print(f"{len(tickers)} settled daily events to rebuild (archive cutoff {cutoff})")

    print("fetching Yahoo CL=F history...")
    spot = Spot()

    all_rows, days = [], []
    for n, ev in enumerate(tickers, 1):
        try:
            mk = k.get(f"/markets?event_ticker={ev}&limit=100", cache_key=f"markets_{ev}")["markets"]
            archived = False
            if not mk:   # settled before the cutoff: lives in the historical archive
                mk = k.get(f"/historical/markets?event_ticker={ev}&limit=100", cache_key=f"hmarkets_{ev}")["markets"]
                archived = True
            mk = [m for m in mk if m.get("strike_type") == "greater" and m.get("floor_strike") is not None]
            if not mk:
                print(f"  [{n}/{len(tickers)}] {ev}: no above-strike ladder, skipped")
                continue
            vals = [m.get("expiration_value") for m in mk if m.get("expiration_value")]
            settle = float(vals[0]) if vals else None
            candles = candles_for_event(k, ev, mk, archived)
            rows = rebuild_event(ev, mk, candles, spot, settle)
        except Exception as exc:  # noqa: BLE001 - one bad day must not stop the backfill
            print(f"  [{n}/{len(tickers)}] {ev}: failed ({exc})")
            continue
        all_rows += rows
        last = rows[-1] if rows else {}
        with_spot = sum(r["spot"] is not None for r in rows)
        days.append({"event_date": event_date(ev).isoformat(), "event": ev, "minutes": len(rows),
                     "minutes_with_spot": with_spot, "settle": settle,
                     "contract": (mk[0].get("custom_strike") or {}).get("front_month_contract"),
                     "uniform_050": all(abs(b - a - 0.5) < 1e-6 for a, b in zip(
                         *(lambda s: (s, s[1:]))(sorted(float(m["floor_strike"]) for m in mk)))),
                     "final_mean": last.get("mean"), "final_spot": last.get("spot")})
        print(f"  [{n}/{len(tickers)}] {ev}: {len(rows)} min, {with_spot} with spot, settle {settle}"
              f"  (kalshi calls so far {k.calls})")

    os.makedirs(out_dir, exist_ok=True)
    for name, rows in (("minutes.csv", all_rows), ("days.csv", days)):
        if not rows:
            continue
        with open(os.path.join(out_dir, name), "w", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=list(rows[0].keys()))
            w.writeheader()
            w.writerows(rows)
    print(f"wrote {len(all_rows)} minute rows / {len(days)} days to {out_dir}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
