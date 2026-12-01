// Trade engine — pure functions over AppState. No I/O, so the same logic can
// run on a server against Supabase / Postgres later.

import type { AppState, Market, Payout, Position, PriceEvidence, Side, Trade, User } from "@/types";
import {
  isTradable,
  MAX_SHARES_PER_MARKET,
  PAYOUT_PER_SHARE_CENTS,
  RESET_THRESHOLD,
  STARTING_BALANCE,
  quote,
  round2,
  sidePrice,
} from "@/lib/markets";

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

let counter = 0;
export function newId(prefix: string): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function getPosition(state: AppState, userId: string, marketId: string): Position {
  return (
    state.positions.find((p) => p.userId === userId && p.marketId === marketId) ?? {
      userId,
      marketId,
      yesShares: 0,
      noShares: 0,
      averagePrice: { yes: 0, no: 0 },
    }
  );
}

function upsertPosition(positions: Position[], pos: Position): Position[] {
  const i = positions.findIndex((p) => p.userId === pos.userId && p.marketId === pos.marketId);
  if (i === -1) return [...positions, pos];
  const next = positions.slice();
  next[i] = pos;
  return next;
}

function replaceById<T extends { id: string }>(list: T[], item: T): T[] {
  return list.map((x) => (x.id === item.id ? item : x));
}

export interface TradeRequest {
  userId: string;
  marketId: string;
  side: Side;
  action: "buy" | "sell";
  shares: number;
  now?: string;
}

/** Checks a trade without applying it. Returns a plain-language reason if it is not allowed. */
export function checkTrade(state: AppState, req: TradeRequest): string | null {
  const user = state.users.find((u) => u.id === req.userId);
  const market = state.markets.find((m) => m.id === req.marketId);
  if (!user) return "Join Trini Predict first to start trading.";
  if (!user.is18Confirmed) return "Please confirm you are 18 or older before trading.";
  if (!market) return "Market not found.";
  if (!isTradable(market)) return "This market is no longer open for trading.";
  if (!Number.isInteger(req.shares) || req.shares <= 0) return "Enter a whole number of shares (1 or more).";

  const pos = getPosition(state, req.userId, req.marketId);
  const q = quote(market, req.side, req.action, req.shares);

  if (req.action === "buy") {
    const held = pos.yesShares + pos.noShares;
    if (held + req.shares > MAX_SHARES_PER_MARKET) {
      const room = Math.max(0, MAX_SHARES_PER_MARKET - held);
      return `Position limit reached: you can hold at most ${MAX_SHARES_PER_MARKET} shares in one market. You hold ${held}, so you can buy ${room} more here.`;
    }
    if (q.total > user.playBalance + 1e-9) {
      return `Not enough play points: this costs ${q.total.toFixed(2)} pts and you have ${user.playBalance.toFixed(2)} pts.`;
    }
  } else {
    const held = req.side === "yes" ? pos.yesShares : pos.noShares;
    if (req.shares > held) return `You only hold ${held} ${req.side.toUpperCase()} shares in this market.`;
  }
  return null;
}

export function placeTrade(state: AppState, req: TradeRequest): Result<{ state: AppState; trade: Trade }> {
  const err = checkTrade(state, req);
  if (err) return { ok: false, error: err };

  const now = req.now ?? new Date().toISOString();
  const user = state.users.find((u) => u.id === req.userId)!;
  const market = state.markets.find((m) => m.id === req.marketId)!;
  const pos = getPosition(state, req.userId, req.marketId);
  const q = quote(market, req.side, req.action, req.shares);

  const trade: Trade = {
    id: newId("t"),
    userId: req.userId,
    marketId: req.marketId,
    side: req.side,
    action: req.action,
    shares: req.shares,
    priceAtTrade: q.avgPrice,
    totalCost: q.total,
    createdAt: now,
  };

  const key = req.side === "yes" ? "yesShares" : "noShares";
  const held = pos[key];
  let nextPos: Position;
  if (req.action === "buy") {
    const newShares = held + req.shares;
    const newAvg = round2((held * pos.averagePrice[req.side] + req.shares * q.avgPrice) / newShares);
    nextPos = { ...pos, [key]: newShares, averagePrice: { ...pos.averagePrice, [req.side]: newAvg } };
  } else {
    const newShares = held - req.shares;
    nextPos = {
      ...pos,
      [key]: newShares,
      averagePrice: { ...pos.averagePrice, [req.side]: newShares === 0 ? 0 : pos.averagePrice[req.side] },
    };
  }

  const nextUser: User = {
    ...user,
    playBalance: round2(user.playBalance + (req.action === "buy" ? -q.total : q.total)),
  };
  const nextMarket: Market = { ...market, currentYesPrice: q.newYesPrice, volume: market.volume + req.shares };

  const history = state.priceHistory[market.id] ?? [];
  return {
    ok: true,
    value: {
      trade,
      state: {
        ...state,
        users: replaceById(state.users, nextUser),
        markets: replaceById(state.markets, nextMarket),
        positions: upsertPosition(state.positions, nextPos),
        trades: [trade, ...state.trades],
        priceHistory: { ...state.priceHistory, [market.id]: [...history, { t: now, p: q.newYesPrice }] },
      },
    },
  };
}

/* ------------------------------------------------------------------ */
/* Admin: close & resolve                                              */
/* ------------------------------------------------------------------ */

export function closeMarket(state: AppState, marketId: string): Result<AppState> {
  const m = state.markets.find((x) => x.id === marketId);
  if (!m) return { ok: false, error: "Market not found." };
  if (m.status !== "open") return { ok: false, error: "Only open markets can be closed." };
  return { ok: true, value: { ...state, markets: replaceById(state.markets, { ...m, status: "closed" }) } };
}

export const MIN_RESOLUTION_NOTE = 30;

/**
 * Resolve a market as Yes or No. Each winning share pays 100c (1 point) to its
 * holder; losing shares pay nothing. Positions are kept for history but the
 * market is no longer tradable.
 */
export function resolveMarket(
  state: AppState,
  marketId: string,
  outcome: Side,
  note: string,
  evidence?: PriceEvidence | null,
  now: string = new Date().toISOString(),
): Result<{ state: AppState; payouts: Payout[] }> {
  const m = state.markets.find((x) => x.id === marketId);
  if (!m) return { ok: false, error: "Market not found." };
  if (m.status === "resolved-yes" || m.status === "resolved-no") return { ok: false, error: "Market is already resolved." };
  if (!note || note.trim().length < MIN_RESOLUTION_NOTE) {
    return {
      ok: false,
      error: `A resolution note is required (at least ${MIN_RESOLUTION_NOTE} characters): say what was checked, when, and what the result was.`,
    };
  }

  const payouts: Payout[] = [];
  let users = state.users;
  for (const pos of state.positions.filter((p) => p.marketId === marketId)) {
    const shares = outcome === "yes" ? pos.yesShares : pos.noShares;
    if (shares <= 0) continue;
    const amount = round2((shares * PAYOUT_PER_SHARE_CENTS) / 100);
    payouts.push({ id: newId("p"), userId: pos.userId, marketId, winningSide: outcome, shares, amount, createdAt: now });
    users = users.map((u) => (u.id === pos.userId ? { ...u, playBalance: round2(u.playBalance + amount) } : u));
  }

  const finalPrice = outcome === "yes" ? 100 : 0;
  const resolved: Market = {
    ...m,
    status: outcome === "yes" ? "resolved-yes" : "resolved-no",
    resolutionNote: note.trim(),
    resolvedAt: now,
    currentYesPrice: finalPrice,
    priceEvidence: evidence ?? m.priceEvidence ?? null,
  };
  const history = state.priceHistory[m.id] ?? [];
  return {
    ok: true,
    value: {
      payouts,
      state: {
        ...state,
        users,
        markets: replaceById(state.markets, resolved),
        payouts: [...payouts, ...state.payouts],
        priceHistory: { ...state.priceHistory, [m.id]: [...history, { t: now, p: finalPrice }] },
      },
    },
  };
}

/* ------------------------------------------------------------------ */
/* Daily reset                                                         */
/* ------------------------------------------------------------------ */

export function todayKey(d: Date = new Date()): string {
  return d.toLocaleDateString("en-CA"); // YYYY-MM-DD in local time
}

export function canReset(user: User, today: string = todayKey()): { allowed: boolean; reason: string } {
  if (user.playBalance >= RESET_THRESHOLD) {
    return { allowed: false, reason: `Reset is available when your balance drops below ${RESET_THRESHOLD} pts.` };
  }
  if (user.lastResetDate === today) {
    return { allowed: false, reason: "You have already reset today. Come back tomorrow — there is no rush." };
  }
  return { allowed: true, reason: "" };
}

export function resetBalance(state: AppState, userId: string, today: string = todayKey()): Result<AppState> {
  const user = state.users.find((u) => u.id === userId);
  if (!user) return { ok: false, error: "User not found." };
  const check = canReset(user, today);
  if (!check.allowed) return { ok: false, error: check.reason };
  const topUp = round2(STARTING_BALANCE - user.playBalance);
  const next: User = {
    ...user,
    playBalance: STARTING_BALANCE,
    totalFunded: round2(user.totalFunded + topUp),
    lastResetDate: today,
  };
  return { ok: true, value: { ...state, users: replaceById(state.users, next) } };
}

/* ------------------------------------------------------------------ */
/* Valuation, P/L, leaderboard                                         */
/* ------------------------------------------------------------------ */

/** Mark-to-market value (points) of a position at current prices. Resolved markets are already paid out. */
export function positionValue(market: Market, pos: Position): number {
  if (market.status === "resolved-yes" || market.status === "resolved-no") return 0;
  return round2((pos.yesShares * sidePrice(market, "yes") + pos.noShares * sidePrice(market, "no")) / 100);
}

export function positionCost(pos: Position): number {
  return round2((pos.yesShares * pos.averagePrice.yes + pos.noShares * pos.averagePrice.no) / 100);
}

export function userNetWorth(state: AppState, userId: string): number {
  const user = state.users.find((u) => u.id === userId);
  if (!user) return 0;
  let total = user.playBalance;
  for (const pos of state.positions) {
    if (pos.userId !== userId) continue;
    const m = state.markets.find((x) => x.id === pos.marketId);
    if (m) total += positionValue(m, pos);
  }
  return round2(total);
}

/** Profit = everything you have now (cash + open positions at current prices) − every point you were given. */
export function userProfit(state: AppState, userId: string): number {
  const user = state.users.find((u) => u.id === userId);
  if (!user) return 0;
  return round2(userNetWorth(state, userId) - user.totalFunded);
}

export interface LeaderRow {
  user: User;
  profit: number;
  netWorth: number;
  trades: number;
  marketsResolvedRight: number;
}

export function leaderboard(state: AppState): LeaderRow[] {
  return state.users
    .filter((u) => u.isDemo || u.id === state.currentUserId)
    .map((u) => ({
      user: u,
      profit: userProfit(state, u.id),
      netWorth: userNetWorth(state, u.id),
      trades: state.trades.filter((t) => t.userId === u.id).length,
      marketsResolvedRight: new Set(state.payouts.filter((p) => p.userId === u.id).map((p) => p.marketId)).size,
    }))
    .sort((a, b) => b.profit - a.profit);
}
