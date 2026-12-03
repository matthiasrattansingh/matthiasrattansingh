#!/usr/bin/env python3
"""Is the Kalshi implied-mean vs spot gap mean reverting, and who does the reverting?

Reads data/backfill/minutes.csv (from backfill.py) and prints a report, also saved to
data/backfill/report.md.

    python3 analyze.py [path/to/backfill-dir]

Everything is sampled on a 5-minute grid (Yahoo's spot resolution for most of the window), and every
regression uses only information available at time t to predict t+h. Standard errors are
clustered by day, because minutes within one day are not independent.
"""
from __future__ import annotations

import csv
import math
import os
import sys
from collections import defaultdict
from datetime import datetime
from zoneinfo import ZoneInfo

ET = ZoneInfo("America/New_York")
RIEMANN_BIAS = 0.25        # lowest strike + 0.5*sum(P) is a left Riemann sum: ~half a $0.50 step high
MISMATCH = 0.50            # |spot at settle - settle| above this => CL=F and Kalshi track different months


def load(path):
    rows = []
    with open(path) as fh:
        for r in csv.DictReader(fh):
            for k in ("t_ms", "mins_to_settle"):
                r[k] = int(r[k])
            for k in ("mean", "median", "band_prob", "spot", "gap", "settle"):
                r[k] = float(r[k]) if r[k] not in ("", "None") else None
            rows.append(r)
    return rows


# ------------------------------------------------------------------ small stats helpers
def ols_cluster(x, y, groups):
    """y = a + b x. Returns b, day-clustered SE of b, n, number of clusters."""
    n = len(x)
    if n < 10:
        return float("nan"), float("nan"), n, 0
    mx, my = sum(x) / n, sum(y) / n
    sxx = sum((xi - mx) ** 2 for xi in x)
    b = sum((xi - mx) * (yi - my) for xi, yi in zip(x, y)) / sxx
    a = my - b * mx
    by = defaultdict(float)
    for xi, yi, g in zip(x, y, groups):
        by[g] += (xi - mx) * (yi - a - b * xi)
    G = len(by)
    var = sum(v * v for v in by.values()) / sxx ** 2 * (G / max(G - 1, 1))
    return b, math.sqrt(var), n, G


def ols2_cluster(x1, x2, y, groups):
    """y = a + b1 x1 + b2 x2, day-clustered SEs. Returns (b1, se1, b2, se2)."""
    n = len(y)
    X = [(1.0, a, b) for a, b in zip(x1, x2)]
    XtX = [[sum(r[i] * r[j] for r in X) for j in range(3)] for i in range(3)]
    Xty = [sum(r[i] * yi for r, yi in zip(X, y)) for i in range(3)]
    inv = _inv3(XtX)
    beta = [sum(inv[i][j] * Xty[j] for j in range(3)) for i in range(3)]
    meat = [[0.0] * 3 for _ in range(3)]
    sums = defaultdict(lambda: [0.0, 0.0, 0.0])
    for r, yi, g in zip(X, y, groups):
        e = yi - sum(bk * rk for bk, rk in zip(beta, r))
        for i in range(3):
            sums[g][i] += r[i] * e
    for v in sums.values():
        for i in range(3):
            for j in range(3):
                meat[i][j] += v[i] * v[j]
    G = len(sums)
    c = G / max(G - 1, 1)
    V = [[c * sum(inv[i][k] * meat[k][l] * inv[l][j] for k in range(3) for l in range(3)) for j in range(3)]
         for i in range(3)]
    return beta[1], math.sqrt(V[1][1]), beta[2], math.sqrt(V[2][2])


def _inv3(m):
    (a, b, c), (d, e, f_), (g, h, i) = m
    det = a * (e * i - f_ * h) - b * (d * i - f_ * g) + c * (d * h - e * g)
    return [[(e * i - f_ * h) / det, (c * h - b * i) / det, (b * f_ - c * e) / det],
            [(f_ * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f_) / det],
            [(d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det]]


def summ(v):
    v = [x for x in v if x is not None]
    if not v:
        return dict(n=0)
    n = len(v)
    m = sum(v) / n
    s = math.sqrt(sum((x - m) ** 2 for x in v) / max(n - 1, 1))
    srt = sorted(v)
    return dict(n=n, mean=m, sd=s, median=srt[n // 2], mae=sum(abs(x) for x in v) / n,
                rmse=math.sqrt(sum(x * x for x in v) / n))


def f(x, d=3):
    return "—" if x is None or (isinstance(x, float) and math.isnan(x)) else f"{x:+.{d}f}"


def main() -> int:
    base = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "backfill")
    path = os.path.join(base, "minutes.csv")
    if not os.path.exists(path):
        print("run backfill.py first")
        return 1
    rows = load(path)
    out = []
    p = out.append

    # ---- day quality: drop days where CL=F is a different contract month than Kalshi settles on
    by_day = defaultdict(list)
    for r in rows:
        by_day[r["event_date"]].append(r)
    nonuniform = set()
    dpath = os.path.join(base, "days.csv")
    if os.path.exists(dpath):
        with open(dpath) as fh:
            nonuniform = {d["event_date"] for d in csv.DictReader(fh) if d.get("uniform_050") == "False"}
    good, bad = set(), []
    for d, rs in by_day.items():
        last = next((r for r in reversed(rs) if r["spot"] is not None and r["mins_to_settle"] <= 10), None)
        st = rs[-1]["settle"]
        if last is None or st is None or d in nonuniform:
            continue
        if abs(last["spot"] - st) > MISMATCH:
            bad.append((d, round(last["spot"] - st, 2)))
        else:
            good.add(d)
    days_all = sorted(by_day)
    p(f"# Kalshi WTI implied mean vs CL=F: historical check\n")
    p(f"Days rebuilt: {len(days_all)} ({days_all[0]} to {days_all[-1]}). "
      f"Usable with intraday spot at settle: {len(good)}. Excluded as contract-month mismatch "
      f"(|CL=F at settle − Kalshi settle| > ${MISMATCH:.2f}, usually around the monthly roll): {len(bad)}"
      + (f" — {', '.join(f'{d} ({g:+.2f})' for d, g in sorted(bad))}" if bad else "") + ". "
      + (f"Also excluded, because its strikes are not all $0.50 apart and the mean formula assumes they are: "
         f"{', '.join(sorted(nonuniform))}." if nonuniform else "") + "\n")

    # ---- 5-minute grid, intraday spot only (1m/5m), usable days
    grid = [r for r in rows if r["event_date"] in good and r["mins_to_settle"] % 5 == 0
            and r["spot"] is not None and r["spot_res"] in ("1m", "5m")]
    day_session = lambda r: datetime.fromtimestamp(r["t_ms"] / 1000, ET).hour * 60 + \
        datetime.fromtimestamp(r["t_ms"] / 1000, ET).minute >= 9 * 60  # 9:00 AM ET onward
    intraday_days = sorted({r["event_date"] for r in grid})
    p(f"Intraday analysis: {len(grid)} five-minute observations over {len(intraday_days)} days "
      f"({intraday_days[0] if intraday_days else '—'} to {intraday_days[-1] if intraday_days else '—'}).\n")

    # ---- 1. level
    g = summ([r["gap"] for r in grid])
    gd = summ([r["gap"] for r in grid if day_session(r)])
    p("## 1. Where the gap sits\n")
    p("| | mean | median | sd |\n|---|---|---|---|")
    p(f"| gap, all hours | {f(g.get('mean'))} | {f(g.get('median'))} | {g.get('sd', 0):.3f} |")
    p(f"| gap, 9:00 AM ET → settle | {f(gd.get('mean'))} | {f(gd.get('median'))} | {gd.get('sd', 0):.3f} |")
    p(f"\nThe formula's built-in offset is about +${RIEMANN_BIAS:.2f}, so a gap near that is 'no disagreement'. "
      f"Reversion below is measured around each sample's own average gap, not around zero.\n")
    gbar = g.get("mean", 0.0)

    # ---- index by day/time for lookahead pairs
    idx = {(r["event_date"], r["mins_to_settle"]): r for r in grid}

    def pairs(h, session_only=False, with_lag=False):
        xs, dspot, dmean, dgap, grp, lag = [], [], [], [], [], []
        for r in grid:
            if session_only and not day_session(r):
                continue
            if (r["mins_to_settle"] // 5) % (h // 5):        # non-overlapping windows
                continue
            nx = idx.get((r["event_date"], r["mins_to_settle"] - h))
            pv = idx.get((r["event_date"], r["mins_to_settle"] + h))
            if not nx or (with_lag and not pv):
                continue
            if with_lag:
                lag.append(r["spot"] - pv["spot"])
            xs.append(r["gap"] - gbar)
            dspot.append(nx["spot"] - r["spot"])
            dmean.append(nx["mean"] - r["mean"])
            dgap.append(nx["gap"] - r["gap"])
            grp.append(r["event_date"])
        return (xs, dspot, dmean, dgap, grp, lag) if with_lag else (xs, dspot, dmean, dgap, grp)

    # ---- 2. persistence / half-life
    p("## 2. How fast the gap closes\n")
    p("Regress the change in the gap over the next h minutes on today's gap (deviation from its average). "
      "A slope of −1 means it fully closes within h; 0 means no reversion.\n")
    p("| horizon | slope Δgap on gap | (SE) | implied half-life | n | days |\n|---|---|---|---|---|---|")
    for h in (5, 15, 30, 60):
        xs, _, _, dg, grp = pairs(h)
        b, se, n, G = ols_cluster(xs, dg, grp)
        phi = 1 + b
        hl = (math.log(0.5) / math.log(phi) * h) if 0 < phi < 1 else float("nan")
        p(f"| {h} min | {f(b)} | {se:.3f} | {'—' if math.isnan(hl) else f'{hl:.0f} min'} | {n} | {G} |")

    # ---- 3. who moves
    p("\n## 3. Who closes it: spot or Kalshi?\n")
    p("Same windows, split into the two legs. If spot's slope is positive and significant, a wide gap "
      "predicts futures moving toward Kalshi (a futures signal). If only the Kalshi mean moves, Kalshi is "
      "catching up to the futures and there is nothing to trade in futures.\n")
    p("| horizon | spot slope (SE) | t | mean slope (SE) | t | share closed by spot |\n|---|---|---|---|---|---|")
    for h in (5, 15, 30, 60):
        xs, ds, dm, _, grp = pairs(h)
        bs, ses, n, G = ols_cluster(xs, ds, grp)
        bm, sem, _, _ = ols_cluster(xs, dm, grp)
        share = bs / (bs - bm) if (bs - bm) else float("nan")
        p(f"| {h} min | {f(bs)} ({ses:.3f}) | {bs / ses:+.1f} | {f(bm)} ({sem:.3f}) | {bm / sem:+.1f} | "
          f"{'—' if math.isnan(share) else f'{share:.0%}'} |")

    p("\n9:00 AM ET → settle only (the liquid part of the Kalshi day):\n")
    p("| horizon | spot slope (SE) | t | mean slope (SE) | t |\n|---|---|---|---|---|")
    for h in (15, 30, 60):
        xs, ds, dm, _, grp = pairs(h, session_only=True)
        bs, ses, n, G = ols_cluster(xs, ds, grp)
        bm, sem, _, _ = ols_cluster(xs, dm, grp)
        p(f"| {h} min | {f(bs)} ({ses:.3f}) | {bs / ses:+.1f} | {f(bm)} ({sem:.3f}) | {bm / sem:+.1f} |")

    p("\n**Control for spot's own last move.** If Kalshi is merely slow, a sharp spot move opens the gap, and any "
      "bounce in spot afterwards looks like 'spot moving toward Kalshi'. Adding spot's change over the previous "
      "h minutes as a second regressor separates the two:\n")
    p("| horizon | gap coef on future Δspot (SE) | t | past-Δspot coef (SE) | t | n |\n|---|---|---|---|---|---|")
    for h in (15, 30, 60):
        xs, ds, _, _, grp, lag = pairs(h, with_lag=True)
        if len(xs) < 30:
            continue
        b1, s1, b2, s2 = ols2_cluster(xs, lag, ds, grp)
        p(f"| {h} min | {f(b1)} ({s1:.3f}) | {b1 / s1:+.1f} | {f(b2)} ({s2:.3f}) | {b2 / s2:+.1f} | {len(xs)} |")

    # quintile table, 30 min
    xs, ds, dm, _, grp = pairs(30)
    if len(xs) >= 50:
        order = sorted(range(len(xs)), key=lambda i: xs[i])
        q = len(order) // 5
        p("\nNext-30-minute moves by gap quintile (gap measured vs its average):\n")
        p("| quintile | avg gap dev | avg Δspot | avg ΔKalshi mean | n |\n|---|---|---|---|---|")
        for k in range(5):
            sel = order[k * q:(k + 1) * q if k < 4 else len(order)]
            p(f"| {k + 1} | {f(sum(xs[i] for i in sel) / len(sel))} | {f(sum(ds[i] for i in sel) / len(sel))} | "
              f"{f(sum(dm[i] for i in sel) / len(sel))} | {len(sel)} |")

    # ---- 4. settle forecasts (all usable days; spot at any resolution that is fresh)
    p("\n## 4. Which predicts the 2:30 PM settle better?\n")
    p("Error = forecast − actual settle, at a fixed time before settle. 'Mean − 0.25' removes the formula's offset.\n")
    p("| before settle | days | spot MAE | mean MAE | mean−0.25 MAE | median MAE | slope of (settle−spot) on gap (SE) |")
    p("|---|---|---|---|---|---|---|")
    all_days_ok = good  # spot resolution may be 60m for older days
    for mts in (360, 240, 120, 60, 30, 15, 5):
        es, em, ec, ed, xs, ys, grp = [], [], [], [], [], [], []
        for d in all_days_ok:
            r = next((x for x in by_day[d] if x["mins_to_settle"] == mts), None)
            if not r or r["settle"] is None or r["spot"] is None:
                continue
            es.append(r["spot"] - r["settle"])
            em.append(r["mean"] - r["settle"])
            ec.append(r["mean"] - RIEMANN_BIAS - r["settle"])
            if r["median"] is not None:
                ed.append(r["median"] - r["settle"])
            xs.append(r["gap"])
            ys.append(r["settle"] - r["spot"])
            grp.append(d)
        if not es:
            continue
        b, se, n, _ = ols_cluster(xs, ys, grp)
        p(f"| {mts // 60}h {mts % 60:02d}m | {len(es)} | {summ(es)['mae']:.3f} | {summ(em)['mae']:.3f} | "
          f"{summ(ec)['mae']:.3f} | {summ(ed)['mae']:.3f} | {f(b, 2)} ({se:.2f}) |")
    p("\nIn the last column, 1 would mean Kalshi's disagreement with spot fully shows up in the settle. 0 would mean "
      "it is pure noise.")

    text = "\n".join(out)
    print(text)
    with open(os.path.join(base, "report.md"), "w") as fh:
        fh.write(text + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
