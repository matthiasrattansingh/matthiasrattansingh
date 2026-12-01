# Trini Predict

A Trinidad & Tobago-first prediction market **prototype**: CPL cricket, weather, Soca & Carnival, doubles prices, energy and public life.

> Prototype for education and entertainment. Play money only. Not gambling, not financial advice, and not a real-money betting service.

## Run it

```bash
cd trini-predict
npm install
npm run dev
```

Open http://localhost:3000. Requires Node.js 20.9+.

The demo state (markets, trades, your account) is kept in your browser's localStorage. **Admin → Reset demo data** restores the seed.

## What's in it

| Page | What it does |
| --- | --- |
| `/` | Hero, featured market, all open markets grouped by category |
| `/market/[id]` | Question, price as `64% chance — 64c`, price chart, trade box, resolution criteria, source and dates, key facts, recent trades |
| `/event/road-march-2027` | Soca "biggest song" event: one Yes/No market per song slot |
| `/portfolio` | Balance, open positions with P/L, resolved payouts, trade history, daily reset |
| `/leaderboard` | Demo users plus you, ranked by play profit |
| `/how-it-works`, `/responsible` | Plain-language explainers (linked in the footer) |
| `/admin` | Create from templates or from scratch, edit, close, resolve with a required note, resolve grouped events, reset demo |

### Rules

- **Units:** you start with 1,000 play points. A share costs its price in cents (64c = 0.64 points), and each winning share pays out 100c (1 point).
- **Pricing:** every 10 shares bought on a side moves that side's price up by 1c (and the other side down by 1c). Selling does the opposite. Each fill is charged the average price across the move. See `lib/markets.ts`.
- **Limits:** at most 200 shares per market. If your balance drops below 10 points, you can reset to 1,000 once per day.
- **Publishing:** a market can't go live until it has a question, criteria, source, resolution date and closing date, with no blank `[slot]` left in any of them. Wording that uses betting language or covers harm or crime is blocked.
- **Resolution:** a note of at least 30 characters is required. Observed-price markets also need all 3 vendors named and priced, plus who checked and how; a photo is optional.

## Code layout

```
types.ts            Market, Trade, Position, User, Payout, MarketEvent, AppState
lib/markets.ts      units, pricing rule, formatting, categories, publish/wording checks
lib/trades.ts       pure trade engine: trade, close, resolve + payout, daily reset, P/L, leaderboard
lib/seed.ts         the 17 seed markets (Soca as a 5-song event), 6 demo users, 36 demo trades, price history
lib/templates.ts    Admin templates: CPL match, Soca award, doubles increase, everyday price, energy benchmark, LNG
lib/store.tsx       React context + localStorage persistence (swap for Supabase/Postgres later)
```

All business rules live in `lib/trades.ts` as pure functions over `AppState`, so the storage layer can be replaced without changing them.

## Placeholders to fill in before anyone else uses it

Each seed market shows a yellow **Demo placeholder** box listing what still needs checking. In summary:

- **CPL:** the CPL 2027 fixtures (opponent, date, venue, start time). All CPL closing dates are placeholders.
- **Soca:** artist and title for song slots A–E, and confirmation of the official body that declares Road March 2027.
- **Doubles:** the 3 vendor names and locations, and a real TT$ benchmark from a launch-day check. TT$10.00 is a placeholder; the check date is Fri 8 Jan 2027.
- **Weather:** confirm the station (Piarco is the default) and the long-term December mean (26.5 °C is a placeholder).
- **Energy:** confirm the ICE Brent and NYMEX Henry Hub source pages. The Brent market covers 1–31 Dec 2026; the gas market runs from 1 Dec 2026 to Carnival Monday.
- **Government:** confirm Carnival Monday (8 Feb 2027), the budget cycle (FY2026/27, check it hasn't already passed) and the passing step (Appropriation Bill passed in both Houses). Also confirm the election-call trigger (the PM's official announcement of the date) and its source (Office of the Prime Minister).

Admin has no authentication. Add some before sharing the site. There is no real-money code, and none should be added without T&T legal advice and a licence.
