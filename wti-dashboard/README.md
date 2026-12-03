# WTI · Kalshi implied distribution vs futures spot

**Live (works anywhere, on any device): <https://trini-predict.vercel.app>**

A live local dashboard that compares the probability distribution implied by Kalshi's daily WTI
settle markets (`KXWTI-…14`, 2:30 PM ET / 1:30 PM CT settle) with the WTI front-month futures price
(Yahoo Finance `CL=F`), polling both every 60 seconds.

**Why Python:** standard library only (`urllib`, `http.server`, `threading`), so there is nothing to
install and it runs with one command.

## Run

```bash
python3 wti-dashboard/server.py
```

Then open <http://127.0.0.1:8765> on the same computer.

### On your phone (same Wi-Fi)

`127.0.0.1` only works on the computer running the server. To open it on a phone:

```bash
python3 wti-dashboard/server.py --lan
```

The terminal prints a line like `on your phone (same Wi-Fi): http://192.168.1.23:8765`. Type that
address into the phone's browser. The phone must be on the same Wi-Fi, and the computer must stay
on with the server running. If it doesn't load:

- macOS may ask "accept incoming connections?" for Python: click **Allow**.
- On Windows, allow Python through the firewall on **Private** networks.
- Some guest or mesh networks block devices from reaching each other; use the main network.

To add it to your home screen: Share, then **Add to Home Screen** (iPhone), or ⋮, then **Add to Home screen** (Android).
The dashboard is read-only, but `--lan` lets anyone on your Wi-Fi view it. Don't use it on public Wi-Fi.

Requires Python 3.9+ (on Windows also `pip install tzdata`).
Chart.js 4.4.7 (MIT) is bundled in `web/vendor/`, so the page needs no CDN.

Options (also settable as environment variables):

| flag | env | default | |
|---|---|---|---|
| `--port` | `WTI_PORT` | `8765` | HTTP port |
| `--lan` | | | listen on all interfaces (same as `--host 0.0.0.0`) and print the phone URL |
| `--host` | `WTI_HOST` | `127.0.0.1` | bind address |
| `--interval` | `WTI_INTERVAL` | `60` | poll seconds (clamped to ≥ 30) |
| `--data-dir` | `WTI_DATA_DIR` | `wti-dashboard/data` | where history lives |
| `--once` | | | poll once, print the computed row as JSON, exit |

## Cloud mode (works anywhere, computer off)

The same dashboard also runs without your computer:

- **Poller:** Supabase Edge Function `wti-poll` (`supabase/functions/wti-poll/index.ts`) in the
  `trini-predict` project. A `pg_cron` job (`wti-poll-every-minute`) calls it every minute. It uses
  the same math, roll-over, 30 s Kalshi floor and backoff as `server.py`.
- **History:** Postgres tables `wti_polls`, `wti_ladders`, `wti_settles` and `wti_state`
  (schema in `supabase/schema.sql`). The public key can read them; only the function can write them.
- **Page:** the same `web/` folder, deployed as static files to the Vercel project `trini-predict`
  (<https://trini-predict.vercel.app>). That project's framework setting was changed from Next.js to
  none. Its earlier Trini Predict deployments are still listed in Vercel and can be promoted back. `web/config.js` points it at Supabase. Any static host works
  (Vercel, Netlify, GitHub Pages); there is no build step. When you run `server.py` locally it
  overrides `config.js`, so local mode keeps using the local poller.

To pause cloud polling: `select cron.unschedule('wti-poll-every-minute');` in the Supabase SQL editor.

## Historical data and analysis

```bash
python3 wti-dashboard/backfill.py --since 2026-09-24   # rebuild past days from Kalshi + Yahoo history
python3 wti-dashboard/analyze.py                       # mean-reversion / who-leads / settle-accuracy report
```

`backfill.py` rebuilds every settled daily event minute by minute. It uses 1-minute Kalshi bid/ask
candles for every strike, the dashboard's own math, and Yahoo CL=F at the finest resolution still
available: 1 minute for the last 7 days, 5 minutes for the last 60 days, 1 hour before that. Days
settled before Kalshi's archive cutoff come from its `/historical` endpoints, one strike at a time,
so those are slow. Raw responses are cached in `data/backfill/raw/`, so reruns are free.

`analysis/` holds the 2026-12-03 run: `report-2026-12-03.md` and `wti_gap_5min.csv`, which covers
47 days on a 5-minute grid. The same 47 days are loaded into Supabase (`wti_polls.source = 'backfill'`),
so they show up in the dashboard's Day picker.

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
