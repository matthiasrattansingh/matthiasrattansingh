// Row <-> app type mapping for the Supabase tables.
import type { Market, MarketEvent, Payout, Position, PricePoint, Trade, User } from "@/types";

/* eslint-disable @typescript-eslint/no-explicit-any */
const num = (v: any) => (v === null || v === undefined ? 0 : Number(v));

export const toMarket = (r: any): Market => ({
  id: r.id,
  slug: r.slug,
  question: r.question,
  category: r.category,
  description: r.description ?? "",
  outcomes: ["Yes", "No"],
  currentYesPrice: num(r.current_yes_price),
  volume: num(r.volume),
  liquidityNote: r.liquidity_note ?? "",
  opensAt: r.opens_at,
  closesAt: r.closes_at,
  resolutionDate: r.resolution_date,
  resolutionSource: r.resolution_source,
  resolutionCriteria: r.resolution_criteria,
  status: r.status,
  resolutionNote: r.resolution_note,
  resolvedAt: r.resolved_at,
  imageEmoji: r.image_emoji,
  featured: !!r.featured,
  eventId: r.event_id,
  outcomeLabel: r.outcome_label,
  keyFacts: r.key_facts ?? [],
  priceCheck: r.price_check,
  priceEvidence: r.price_evidence,
  placeholders: r.placeholders ?? [],
  adminNote: r.admin_note ?? undefined,
  series: r.series ?? null,
});

export const toEvent = (r: any): MarketEvent => ({
  id: r.id,
  title: r.title,
  category: r.category,
  description: r.description ?? "",
  resolutionCriteria: r.resolution_criteria,
  resolutionSource: r.resolution_source,
  resolutionDate: r.resolution_date,
  closesAt: r.closes_at,
  imageEmoji: r.image_emoji,
  note: r.note ?? undefined,
  placeholders: r.placeholders ?? [],
});

export const toUser = (r: any): User => ({
  id: r.id,
  displayName: r.display_name,
  playBalance: num(r.play_balance),
  is18Confirmed: !!r.is_18_confirmed,
  createdAt: r.created_at,
  isDemo: !!r.is_demo,
  totalFunded: num(r.total_funded),
  lastResetDate: r.last_reset_date,
});

export const toTrade = (r: any): Trade & { displayName?: string } => ({
  id: r.id,
  userId: r.user_id,
  marketId: r.market_id,
  side: r.side,
  action: r.action,
  shares: num(r.shares),
  priceAtTrade: num(r.price_at_trade),
  totalCost: num(r.total_cost),
  createdAt: r.created_at,
  displayName: r.profiles?.display_name,
});

export const toPosition = (r: any): Position => ({
  userId: r.user_id,
  marketId: r.market_id,
  yesShares: num(r.yes_shares),
  noShares: num(r.no_shares),
  averagePrice: { yes: num(r.avg_yes), no: num(r.avg_no) },
});

export const toPayout = (r: any): Payout => ({
  id: r.id,
  userId: r.user_id,
  marketId: r.market_id,
  winningSide: r.winning_side,
  shares: num(r.shares),
  amount: num(r.amount),
  createdAt: r.created_at,
});

export const toPoint = (r: any): PricePoint => ({ t: r.t, p: num(r.p) });

/** Market (camelCase) patch -> admin RPC payload (snake_case). */
export function marketPatchToJson(m: Partial<Market>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const map: [keyof Market, string][] = [
    ["id", "id"], ["question", "question"], ["category", "category"], ["description", "description"],
    ["currentYesPrice", "current_yes_price"], ["closesAt", "closes_at"], ["resolutionDate", "resolution_date"],
    ["resolutionSource", "resolution_source"], ["resolutionCriteria", "resolution_criteria"], ["imageEmoji", "image_emoji"],
    ["keyFacts", "key_facts"], ["priceCheck", "price_check"], ["featured", "featured"], ["outcomeLabel", "outcome_label"],
    ["placeholders", "placeholders"], ["adminNote", "admin_note"], ["eventId", "event_id"],
  ];
  for (const [k, col] of map) if (k in m) out[col] = (m as any)[k] ?? null;
  return out;
}
