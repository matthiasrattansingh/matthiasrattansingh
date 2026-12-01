import type { Category, Market, MarketStatus, Side } from "@/types";

/* ------------------------------------------------------------------ */
/* Units                                                               */
/* ------------------------------------------------------------------ */
// Play money is counted in "points". A share's price is quoted in cents
// (0–100c) and a winning share pays out 100c = 1 point. So "64% chance — 64c"
// means one Yes share costs 0.64 points and pays 1 point if Yes happens.

export const STARTING_BALANCE = 1000;
export const MAX_SHARES_PER_MARKET = 200;
export const PAYOUT_PER_SHARE_CENTS = 100;
export const RESET_THRESHOLD = 10; // a user "has run out" below 10 points

/* ------------------------------------------------------------------ */
/* Pricing rule (documented here and on /how-it-works)                 */
/* ------------------------------------------------------------------ */
// Simple, explainable market maker: every 10 shares bought on a side moves
// that side's price UP by 1 point (1c); every 10 shares sold moves it DOWN by
// 1c. Yes + No always = 100c, so buying Yes pushes No down and vice versa.
// A fill is charged the average of the price before and after the move, so a
// big order pays a little more than a small one. Prices stay between 1c–99c.
export const SHARES_PER_PRICE_POINT = 10;
export const PRICE_RULE_SENTENCE =
  "Every 10 shares bought on a side moves that side's price up by 1c (and the other side down by 1c); selling does the opposite, and you pay the average price across that move.";

export const MIN_PRICE = 1;
export const MAX_PRICE = 99;

const round1 = (n: number) => Math.round(n * 10) / 10;
export const round2 = (n: number) => Math.round(n * 100) / 100;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export interface Quote {
  side: Side;
  action: "buy" | "sell";
  shares: number;
  startPrice: number; // cents, for the chosen side
  endPrice: number; // cents, for the chosen side
  avgPrice: number; // cents
  total: number; // points paid (buy) or received (sell)
  newYesPrice: number;
}

export function sidePrice(market: Pick<Market, "currentYesPrice">, side: Side): number {
  return side === "yes" ? market.currentYesPrice : round1(100 - market.currentYesPrice);
}

export function quote(
  market: Pick<Market, "currentYesPrice">,
  side: Side,
  action: "buy" | "sell",
  shares: number,
): Quote {
  const p0 = sidePrice(market, side);
  const move = shares / SHARES_PER_PRICE_POINT;
  const p1 = round1(clamp(action === "buy" ? p0 + move : p0 - move, MIN_PRICE, MAX_PRICE));
  const avg = round2((p0 + p1) / 2);
  const total = round2((shares * avg) / 100);
  const newYesPrice = side === "yes" ? p1 : round1(100 - p1);
  return { side, action, shares, startPrice: p0, endPrice: p1, avgPrice: avg, total, newYesPrice };
}

/* ------------------------------------------------------------------ */
/* Formatting                                                          */
/* ------------------------------------------------------------------ */

export function fmtPrice(cents: number): string {
  return `${Math.round(cents)}c`;
}

export function fmtChance(cents: number): string {
  return `${Math.round(cents)}% chance — ${fmtPrice(cents)}`;
}

export function fmtPoints(n: number): string {
  const v = round2(n);
  return `${v.toLocaleString("en-TT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} pts`;
}

export function fmtSignedPoints(n: number): string {
  const v = round2(n);
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${fmtPoints(Math.abs(v))}`;
}

export function fmtDate(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return d.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function fmtDateTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function fmtTT(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "TT$—";
  return `TT$${n.toFixed(2)}`;
}

/* ------------------------------------------------------------------ */
/* Categories                                                          */
/* ------------------------------------------------------------------ */

export const CATEGORIES: { name: Category; emoji: string; blurb: string }[] = [
  { name: "CPL Cricket", emoji: "🏏", blurb: "Caribbean Premier League" },
  { name: "Weather", emoji: "🌦️", blurb: "Rain, heat and storm season" },
  { name: "Soca & Carnival", emoji: "🎶", blurb: "Music and the road" },
  { name: "Travel & Transport", emoji: "🚐", blurb: "Maxi-taxis, buses, fuel and the sea bridge" },
  { name: "Food & Prices", emoji: "🥙", blurb: "Everyday prices, checked on the street" },
  { name: "Culture", emoji: "🇹🇹", blurb: "Sport and national moments" },
  { name: "Energy", emoji: "🛢️", blurb: "Oil and gas benchmarks" },
  { name: "Government & Public Life", emoji: "🏛️", blurb: "Public process and timing" },
];

export function categoryEmoji(c: Category): string {
  return CATEGORIES.find((x) => x.name === c)?.emoji ?? "•";
}

/* ------------------------------------------------------------------ */
/* Status & validation                                                 */
/* ------------------------------------------------------------------ */

/** Open for trading: status is open AND the closing time has not passed. */
export function isTradable(m: Pick<Market, "status" | "closesAt">, now: Date = new Date()): boolean {
  return m.status === "open" && new Date(m.closesAt).getTime() > now.getTime();
}

export function statusLabel(s: MarketStatus): string {
  switch (s) {
    case "open":
      return "Open";
    case "closed":
      return "Closed — awaiting result";
    case "resolved-yes":
      return "Resolved: Yes";
    case "resolved-no":
      return "Resolved: No";
  }
}

const BLANK_PATTERN = /\[[^\]]*\]/; // "[Team A]"-style template slot left unfilled

/**
 * A market may only go live when the question and the four plain-language
 * resolution fields are filled in, and no template slot like "[date]" is left
 * blank in them.
 */
export function publishProblems(m: Pick<
  Market,
  "question" | "resolutionCriteria" | "resolutionSource" | "resolutionDate" | "closesAt"
>): string[] {
  const problems: string[] = [];
  const req: [string, string][] = [
    ["Question", m.question],
    ["How it resolves (criteria)", m.resolutionCriteria],
    ["Resolution source", m.resolutionSource],
    ["Resolution date", m.resolutionDate],
    ["Closing date", m.closesAt],
  ];
  for (const [label, v] of req) {
    if (!v || !v.trim()) problems.push(`${label} is required.`);
    else if (BLANK_PATTERN.test(v)) problems.push(`${label} still has a blank template slot: ${v.match(BLANK_PATTERN)![0]}`);
  }
  if (m.closesAt && m.resolutionDate && m.closesAt.slice(0, 10) > m.resolutionDate.slice(0, 10)) {
    problems.push("Closing date must be on or before the resolution date.");
  }
  return problems;
}

/** Wording guard for v1: no "bet/wager/odds", no harm, no election-winner markets. */
const BLOCKED_TERMS = [
  /\bbet(s|ting)?\b/i,
  /\bwager/i,
  /\bodds\b/i,
  /\bjackpot\b/i,
  /\b(die|dies|death|dead|kill|killed|murder|shooting|stabbing)\b/i,
  /\binjur/i,
  /\b(crime|crimes|robbery|arrest|arrested)\b/i,
  /\bwho will win the (general )?election\b/i,
  /\bwin (the|a) (general )?election\b/i,
  /\b(party|candidate) win\b/i,
];

export function wordingProblems(text: string): string[] {
  return BLOCKED_TERMS.filter((re) => re.test(text)).map(
    (re) => `Wording not allowed in v1 (matches ${re.source.replace(/\\b/g, "")}). Keep to culture, sport, weather, music, public prices, energy and public process.`,
  );
}

export function median(nums: number[]): number | null {
  const xs = nums.filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (xs.length === 0) return null;
  const mid = Math.floor(xs.length / 2);
  return xs.length % 2 ? xs[mid] : round2((xs[mid - 1] + xs[mid]) / 2);
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 90)
    .replace(/^-+|-+$/g, "");
}
