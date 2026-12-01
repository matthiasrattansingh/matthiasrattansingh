// Core data types for Trini Predict.
// Structured so the localStorage layer in lib/store.tsx can later be swapped
// for Supabase / Postgres tables with the same shapes.

export type Category =
  | "CPL Cricket"
  | "Weather"
  | "Soca & Carnival"
  | "Food & Prices"
  | "Culture"
  | "Energy"
  | "Government & Public Life"
  | "Travel & Transport";

export type MarketStatus = "open" | "closed" | "resolved-yes" | "resolved-no";

export type Side = "yes" | "no";

/** A labelled fact shown in the "Key facts" box on a market page (benchmark, station, trigger…). */
export interface KeyFact {
  label: string;
  value: string;
}

/** One of the 3 named vendors used by an observed-price (doubles-style) market. */
export interface PriceVendor {
  label: string; // "Vendor 1"
  name: string; // real vendor name — placeholder until filled in Admin
  location: string; // location description
}

/** Observed-price method: median of 3 named vendors vs a TT$ benchmark. */
export interface PriceCheck {
  item: string; // "a standard doubles (one doubles, standard toppings, no extras)"
  benchmarkTT: number; // e.g. 10.00
  checkDate: string; // ISO date
  vendors: PriceVendor[]; // exactly 3
  /** For "increase at all" templates: median recorded when the market was created. */
  launchMedianTT?: number | null;
  launchDate?: string | null;
}

/** Evidence recorded by Admin when resolving an observed-price market. */
export interface PriceEvidence {
  checkDate: string;
  observations: { vendorLabel: string; vendorName: string; priceTT: number | null; note: string }[];
  checkedBy: string;
  method: string; // "in person" | "posted price photo"
  medianTT: number | null;
  photoDataUrl?: string | null;
}

export interface Market {
  id: string;
  slug: string;
  question: string;
  category: Category;
  description: string;
  outcomes: ["Yes", "No"];
  /** 1–99. The Yes price in cents; No price = 100 - currentYesPrice. */
  currentYesPrice: number;
  /** Total shares traded (both sides). */
  volume: number;
  liquidityNote: string;
  opensAt: string;
  closesAt: string;
  resolutionDate: string;
  resolutionSource: string;
  resolutionCriteria: string;
  status: MarketStatus;
  resolutionNote: string | null;
  resolvedAt?: string | null;
  imageEmoji: string;
  featured: boolean;
  /** Multi-outcome grouping (e.g. Soca Song of the Year). */
  eventId?: string | null;
  /** Short label used inside an event list, e.g. "Song A — [Artist] — [Title]". */
  outcomeLabel?: string | null;
  keyFacts?: KeyFact[];
  priceCheck?: PriceCheck | null;
  priceEvidence?: PriceEvidence | null;
  /** Things Admin must replace with checked facts before any real (non-demo) use. */
  placeholders?: string[];
  /** Admin-only notes (not shown on the public page). */
  adminNote?: string;
  /** Recurring daily series this market belongs to (e.g. "daily-rain"), or null. */
  series?: string | null;
}

/** A grouped multi-outcome event — one Yes/No market per outcome. */
export interface MarketEvent {
  id: string;
  title: string;
  category: Category;
  description: string;
  resolutionCriteria: string;
  resolutionSource: string;
  resolutionDate: string;
  closesAt: string;
  imageEmoji: string;
  note?: string;
  placeholders?: string[];
}

export interface Trade {
  id: string;
  userId: string;
  marketId: string;
  side: Side;
  action: "buy" | "sell";
  shares: number;
  /** Average price per share in cents (0–100) for this fill. */
  priceAtTrade: number;
  /** Points paid (buy) or received (sell). Always positive. */
  totalCost: number;
  createdAt: string;
}

export interface Position {
  userId: string;
  marketId: string;
  yesShares: number;
  noShares: number;
  /** Average entry price in cents for each side. */
  averagePrice: { yes: number; no: number };
}

export interface Payout {
  id: string;
  userId: string;
  marketId: string;
  winningSide: Side;
  shares: number;
  amount: number; // points
  createdAt: string;
}

export interface User {
  id: string;
  displayName: string;
  /** Play points. 1 point = 100c; a winning share pays 100c (1 point). */
  playBalance: number;
  is18Confirmed: boolean;
  createdAt: string;
  isDemo?: boolean;
  /** Total play points ever granted (start + daily top-ups) — used for honest profit/loss. */
  totalFunded: number;
  lastResetDate?: string | null;
}

export interface PricePoint {
  t: string; // ISO timestamp
  p: number; // Yes price in cents
}

export interface AppState {
  version: number;
  users: User[];
  markets: Market[];
  events: MarketEvent[];
  trades: Trade[];
  positions: Position[];
  payouts: Payout[];
  priceHistory: Record<string, PricePoint[]>;
  currentUserId: string | null;
}
