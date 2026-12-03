# WTI · Kalshi implied distribution vs futures spot

A live local dashboard that compares the probability distribution implied by Kalshi's daily WTI
settle markets (`KXWTI-…14`, 2:30 PM ET / 1:30 PM CT settle) with the WTI front-month futures price
(Yahoo Finance `CL=F`), polling both every 60 seconds.

**Why Python:** standard library only (`urllib`, `http.server`, `threading`), so there is nothing to
install and it runs with one command.

## Run

```bash
python3 wti-dashboard/server.py
```

Then open <http://127.0.0.1:8765>. Requires Python 3.9+ (on Windows also `pip install tzdata`).
The page loads Chart.js from the jsDelivr CDN, so the browser needs internet access.

Options (also settable as environment variables):

| flag | env | default | |
|---|---|---|---|
| `--port` | `WTI_PORT` | `8765` | HTTP port |
| `--host` | `WTI_HOST` | `127.0.0.1` | bind address |
| `--interval` | `WTI_INTERVAL` | `60` | poll seconds (clamped to ≥ 30) |
| `--data-dir` | `WTI_DATA_DIR` | `wti-dashboard/data` | where history lives |
| `--once` | | | poll once, print the computed row as JSON, exit |

## Where the history lives

```
wti-dashboard/data/
  history/YYYY-MM-DD.jsonl   one line per poll, keyed by the event's settle date
  ladders/YYYY-MM-DD.json    the last full strike ladder seen for that event
  settles.json               actual settle per date, read from Kalshi once the event finalizes
```

Each history line:
`{"ts", "t" (epoch ms), "event", "spot", "spot_stale", "mean", "median", "band_low", "band_high", "band_prob", "gap"}`.
Files are append-only. To replay a day, pick it in the **Day** dropdown or read the JSONL directly.
After the 2:30 PM ET settle the poller rolls to the next trading day's event, so evening polls land
in the next day's file.

## Math (per poll)

- `P(above strike)` = (yes bid + yes ask) / 2.
- **Implied mean** = lowest strike + 0.50 × Σ P. This is a left Riemann sum of the survival
  function, so it reads about $0.25 above a midpoint estimate. That is expected, not a bug.
- **Implied median** = the strike where P crosses 0.50, linearly interpolated.
- **Most likely $0.50 band** = the adjacent strike pair with the largest drop in P. The drop is the
  band's probability.
- **Gap** = implied mean − spot.

## Behaviour

- Kalshi is polled no faster than every 30 s, and Kalshi requests are spaced at least 2 s apart.
  Each failing source backs off exponentially (60 s → 120 s → … max 15 min) on its own schedule.
- A failed poll never crashes the server. The page keeps the last good numbers and shows a
  **stale data** badge plus a banner with the error.
- Weekends and holidays: if no event is listed, the page shows "no event" and keeps checking. If
  the next weekday's event is empty, it tries one more trading day.
- Settles for past days are fetched lazily (one lookup per poll cycle at most, retried every
  10 min until Kalshi marks them finalized).

## Files

- `server.py`: poller, math, JSONL storage and a tiny JSON + static HTTP server
  (`/api/state`, `/api/dates`, `/api/history?date=YYYY-MM-DD`)
- `web/index.html`, `web/app.js`, `web/style.css`: the single-page dashboard (no build step)
