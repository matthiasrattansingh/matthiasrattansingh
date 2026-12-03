// Supabase Edge Function: one poll of Kalshi KXWTI + Yahoo CL=F, called every minute by pg_cron.
// Mirrors server.py: same math, same roll-over, polite rate limits and exponential backoff.
import { createClient } from "npm:@supabase/supabase-js@2";

const KALSHI_URL = "https://api.elections.kalshi.com/trade-api/v2/markets";
const YAHOO_URL = "https://query1.finance.yahoo.com/v8/finance/chart/CL=F?interval=1d&range=1d";
const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const INTERVAL_S = 60;
const KALSHI_MIN_POLL_S = 30;     // never poll Kalshi faster than this, however often we are invoked
const MAX_BACKOFF_S = 900;
const SETTLE_RECHECK_S = 600;
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

// ------------------------------------------------------------------ dates (America/New_York)
type YMD = { y: number; m: number; d: number };
const etFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York", year: "numeric", month: "numeric", day: "numeric",
  hour: "numeric", minute: "numeric", hourCycle: "h23", weekday: "short",
});
function etParts(ms: number) {
  const p = Object.fromEntries(etFmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, hh: +p.hour, mm: +p.minute, wd: p.weekday as string };
}
const iso = (x: YMD) => `${x.y}-${String(x.m).padStart(2, "0")}-${String(x.d).padStart(2, "0")}`;
const fromIso = (s: string): YMD => { const [y, m, d] = s.split("-").map(Number); return { y, m, d }; };
const dow = (x: YMD) => new Date(Date.UTC(x.y, x.m - 1, x.d)).getUTCDay(); // 0 Sun .. 6 Sat
function addDays(x: YMD, n: number): YMD {
  const t = new Date(Date.UTC(x.y, x.m - 1, x.d + n));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}
function nextWeekday(x: YMD): YMD {
  let d = addDays(x, 1);
  while (dow(d) === 0 || dow(d) === 6) d = addDays(d, 1);
  return d;
}
function targetEventDate(nowMs: number): YMD {
  const p = etParts(nowMs);
  let d: YMD = { y: p.y, m: p.m, d: p.d };
  const afterSettle = p.hh > 14 || (p.hh === 14 && p.mm >= 30);
  if (dow(d) === 0 || dow(d) === 6 || afterSettle) d = nextWeekday(d);
  return d;
}
const eventTicker = (x: YMD) =>
  `KXWTI-${String(x.y % 100).padStart(2, "0")}${MONTHS[x.m - 1]}${String(x.d).padStart(2, "0")}14`;
function settleEpochMs(x: YMD): number {
  const est = Date.UTC(x.y, x.m - 1, x.d, 19, 30); // 14:30 EST
  return etParts(est).hh === 15 ? est - 3600e3 : est; // EDT => 18:30 UTC
}

// ------------------------------------------------------------------ math
const num = (v: unknown, dflt = 0) => { const n = Number(v); return Number.isFinite(n) ? n : dflt; };
type Row = { ticker: string; strike: number; bid: number; ask: number; p: number; volume: number; oi: number; drop: number | null };

function buildLadder(markets: any[]): Row[] {
  const rows: Row[] = markets.filter((m) => m.floor_strike != null).map((m) => {
    const bid = num(m.yes_bid_dollars), ask = num(m.yes_ask_dollars);
    return { ticker: m.ticker, strike: num(m.floor_strike), bid, ask, p: (bid + ask) / 2,
             volume: num(m.volume_fp), oi: num(m.open_interest_fp), drop: null };
  }).sort((a, b) => a.strike - b.strike);
  for (let i = 0; i < rows.length - 1; i++) rows[i].drop = rows[i].p - rows[i + 1].p;
  return rows;
}

function computeStats(l: Row[]) {
  if (!l.length) return {};
  const s = l.map((r) => r.strike), p = l.map((r) => r.p);
  const mean = s[0] + 0.5 * p.reduce((a, b) => a + b, 0);
  let median: number | null = null, median_note: string | null = null;
  for (let i = 0; i < p.length - 1; i++) {
    if (p[i] >= 0.5 && p[i + 1] < 0.5) {
      median = s[i] + ((p[i] - 0.5) / (p[i] - p[i + 1])) * (s[i + 1] - s[i]);
      break;
    }
  }
  if (median == null) median_note = p[p.length - 1] >= 0.5 ? "above top strike" : "below bottom strike";
  let bi = 0;
  for (let i = 1; i < p.length - 1; i++) if (p[i] - p[i + 1] > p[bi] - p[bi + 1]) bi = i;
  const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
  return {
    mean: r4(mean), median: median == null ? null : r4(median), median_note,
    band_low: l.length > 1 ? s[bi] : null, band_high: l.length > 1 ? s[bi + 1] : null,
    band_prob: l.length > 1 ? r4(p[bi] - p[bi + 1]) : null, n_strikes: l.length,
  };
}

// ------------------------------------------------------------------ fetching
async function getJSON(url: string, headers: Record<string, string>) {
  const r = await fetch(url, { headers: { Accept: "application/json", ...headers }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`HTTP ${r.status} from ${new URL(url).host}`);
  return r.json();
}
async function kalshiMarkets(ticker: string): Promise<any[]> {
  const q = new URLSearchParams({ event_ticker: ticker, limit: "100" });
  const data = await getJSON(`${KALSHI_URL}?${q}`, { "User-Agent": "wti-dashboard/1.0" });
  return data.markets ?? [];
}
async function yahooSpot(): Promise<{ price: number; ts: number | null }> {
  const data = await getJSON(YAHOO_URL, { "User-Agent": BROWSER_UA });
  const meta = data?.chart?.result?.[0]?.meta;
  if (meta?.regularMarketPrice == null) throw new Error("regularMarketPrice missing");
  return { price: Number(meta.regularMarketPrice), ts: meta.regularMarketTime ? meta.regularMarketTime * 1000 : null };
}
const backoff = (fails: number) => (fails ? Math.min(INTERVAL_S * 2 ** (fails - 1), MAX_BACKOFF_S) : INTERVAL_S);
const errMsg = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}` : String(e));

// ------------------------------------------------------------------ one poll
async function poll() {
  const now = Date.now();
  const { data: stRow } = await db.from("wti_state").select("payload").eq("id", 1).single();
  const st: any = { status: "starting", stats: {}, ladder: [], k_fail: 0, s_fail: 0, k_next: 0, s_next: 0,
                    poll_interval: INTERVAL_S, ...(stRow?.payload ?? {}) };
  let wrote: any = null;

  // -- spot
  if (now >= (st.s_next ?? 0) - 5000) {
    try {
      const { price, ts } = await yahooSpot();
      Object.assign(st, { spot: price, spot_ts: ts, spot_fetched_at: now, spot_error: null, s_fail: 0 });
    } catch (e) {
      st.s_fail = (st.s_fail ?? 0) + 1;
      st.spot_error = errMsg(e);
    }
    st.s_next = now + backoff(st.s_fail) * 1000;
  }

  // -- Kalshi (hard floor of 30 s between polls, whoever calls us)
  const kDue = now >= (st.k_next ?? 0) - 5000 && now - (st.kalshi_attempt_at ?? 0) >= KALSHI_MIN_POLL_S * 1000;
  if (kDue) {
    st.kalshi_attempt_at = now;
    let d = targetEventDate(now);
    const tried: string[] = [];
    let markets: any[] = [];
    try {
      for (let i = 0; i < 2; i++) {          // one extra trading day covers exchange holidays
        tried.push(eventTicker(d));
        markets = await kalshiMarkets(eventTicker(d));
        if (markets.length) break;
        d = nextWeekday(d);
      }
      st.k_fail = 0;
      st.kalshi_error = null;
      st.kalshi_fetched_at = now;
      if (!markets.length) {
        const td = targetEventDate(now);
        Object.assign(st, { status: "no_event", event: tried[0], event_date: iso(td), settle_ts: settleEpochMs(td),
          stats: {}, ladder: [],
          message: `No Kalshi WTI event listed yet (${tried.join(", ")}). Normal on weekends/holidays; will keep checking.` });
      } else {
        const ladder = buildLadder(markets);
        const stats: any = computeStats(ladder);
        Object.assign(st, { status: "ok", event: eventTicker(d), event_date: iso(d), settle_ts: settleEpochMs(d),
                            stats, ladder, message: null });
        const spot = st.spot ?? null;
        wrote = {
          t: new Date(now).toISOString(), event_date: iso(d), event: eventTicker(d), spot,
          spot_stale: !!st.spot_error, mean: stats.mean, median: stats.median, band_low: stats.band_low,
          band_high: stats.band_high, band_prob: stats.band_prob,
          gap: spot == null ? null : Math.round((stats.mean - spot) * 1e4) / 1e4,
        };
        const r1 = await db.from("wti_polls").insert(wrote);
        if (r1.error) throw new Error("db insert: " + r1.error.message);
        await db.from("wti_ladders").upsert({ event_date: iso(d), event: eventTicker(d), t: wrote.t, ladder, stats });
      }
    } catch (e) {
      st.k_fail = (st.k_fail ?? 0) + 1;
      st.kalshi_error = errMsg(e);
    }
    st.k_next = now + backoff(st.k_fail) * 1000;

    // -- settle for at most one past day that lacks a final value
    try {
      const { data: days } = await db.from("wti_days").select("event_date,final").order("event_date", { ascending: false }).limit(60);
      const { data: checked } = await db.from("wti_settles").select("event_date,checked_at");
      const lastCheck = new Map((checked ?? []).map((r: any) => [r.event_date, Date.parse(r.checked_at)]));
      const todo = (days ?? []).find((r: any) => r.event_date !== st.event_date && !r.final &&
        now - (lastCheck.get(r.event_date) ?? 0) > SETTLE_RECHECK_S * 1000);
      if (todo) {
        const ms = await kalshiMarkets(eventTicker(fromIso(todo.event_date)));
        const vals = ms.map((m) => m.expiration_value).filter(Boolean);
        const final = ms.length > 0 && ms.every((m) => ["finalized", "settled"].includes(m.status));
        await db.from("wti_settles").upsert({ event_date: todo.event_date, settle: vals.length ? Number(vals[0]) : null,
                                              final: final && vals.length > 0, checked_at: new Date(now).toISOString() });
      }
    } catch (_) { /* settle lookups are best-effort */ }
  }

  st.last_poll = now;
  st.next_poll = Math.min(st.s_next, st.k_next);
  await db.from("wti_state").update({ payload: st, updated_at: new Date(now).toISOString() }).eq("id", 1);
  return { ok: true, status: st.status, event: st.event, row: wrote, kalshi_error: st.kalshi_error, spot_error: st.spot_error };
}

Deno.serve(async () => {
  try {
    return Response.json(await poll());
  } catch (e) {
    return Response.json({ ok: false, error: errMsg(e) }, { status: 500 });
  }
});
