"use client";

// Demo data layer: the whole AppState lives in React state and is persisted
// to localStorage. Every mutation goes through the pure functions in
// lib/trades.ts, so swapping this file for Supabase / Postgres calls later
// does not change any business rule.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { AppState, Market, MarketEvent, PriceEvidence, Side, User } from "@/types";
import { buildSeedState, SEED_VERSION } from "@/lib/seed";
import {
  closeMarket as closeMarketFn,
  newId,
  placeTrade,
  resetBalance,
  resolveMarket as resolveMarketFn,
  type Result,
  type TradeRequest,
} from "@/lib/trades";
import { STARTING_BALANCE } from "@/lib/markets";

const STORAGE_KEY = "trini-predict:v1";

function load(): AppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed && parsed.version === SEED_VERSION) return parsed;
    }
  } catch {
    // corrupted or unavailable storage — fall back to a fresh seed
  }
  return buildSeedState();
}

function save(state: AppState) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // storage full or blocked (private mode): the demo keeps working in memory
  }
}

interface Store {
  ready: boolean;
  state: AppState;
  currentUser: User | null;
  signUp: (displayName: string, is18Confirmed: boolean) => Result<User>;
  signOut: () => void;
  trade: (req: Omit<TradeRequest, "userId">) => Result<{ newBalance: number }>;
  dailyReset: () => Result<null>;
  createMarket: (m: Market) => Result<Market>;
  updateMarket: (id: string, patch: Partial<Market>) => Result<null>;
  updateEvent: (id: string, patch: Partial<MarketEvent>) => Result<null>;
  closeMarket: (id: string) => Result<null>;
  resolveMarket: (id: string, outcome: Side, note: string, evidence?: PriceEvidence | null) => Result<{ paid: number; winners: number }>;
  resolveEvent: (eventId: string, winningMarketId: string | null, note: string) => Result<{ paid: number }>;
  resetDemo: () => void;
}

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(() => buildSeedState());
  const [ready, setReady] = useState(false);
  const ref = useRef(state);

  useEffect(() => {
    const loaded = load();
    ref.current = loaded;
    setState(loaded);
    setReady(true);
  }, []);

  const commit = useCallback((next: AppState) => {
    ref.current = next;
    setState(next);
    save(next);
  }, []);

  const currentUser = useMemo(
    () => state.users.find((u) => u.id === state.currentUserId) ?? null,
    [state.users, state.currentUserId],
  );

  const signUp: Store["signUp"] = useCallback(
    (displayName, is18Confirmed) => {
      const name = displayName.trim();
      if (name.length < 2 || name.length > 24) return { ok: false, error: "Choose a display name of 2–24 characters." };
      if (!is18Confirmed) return { ok: false, error: "You must confirm you are 18 or older to join." };
      const s = ref.current;
      if (s.users.some((u) => u.displayName.toLowerCase() === name.toLowerCase() && u.id !== s.currentUserId)) {
        return { ok: false, error: "That display name is taken — try another." };
      }
      const user: User = {
        id: newId("u"),
        displayName: name,
        playBalance: STARTING_BALANCE,
        is18Confirmed: true,
        createdAt: new Date().toISOString(),
        totalFunded: STARTING_BALANCE,
        lastResetDate: null,
      };
      commit({ ...s, users: [...s.users, user], currentUserId: user.id });
      return { ok: true, value: user };
    },
    [commit],
  );

  const signOut = useCallback(() => commit({ ...ref.current, currentUserId: null }), [commit]);

  const trade: Store["trade"] = useCallback(
    (req) => {
      const s = ref.current;
      if (!s.currentUserId) return { ok: false, error: "Join Trini Predict first to start trading." };
      const r = placeTrade(s, { ...req, userId: s.currentUserId });
      if (!r.ok) return r;
      commit(r.value.state);
      const u = r.value.state.users.find((x) => x.id === s.currentUserId)!;
      return { ok: true, value: { newBalance: u.playBalance } };
    },
    [commit],
  );

  const dailyReset: Store["dailyReset"] = useCallback(() => {
    const s = ref.current;
    if (!s.currentUserId) return { ok: false, error: "Join first." };
    const r = resetBalance(s, s.currentUserId);
    if (!r.ok) return r;
    commit(r.value);
    return { ok: true, value: null };
  }, [commit]);

  const createMarket: Store["createMarket"] = useCallback(
    (m) => {
      const s = ref.current;
      let id = m.id;
      let n = 2;
      while (s.markets.some((x) => x.id === id)) id = `${m.id}-${n++}`;
      const market = { ...m, id, slug: id };
      commit({
        ...s,
        markets: [...s.markets, market],
        priceHistory: { ...s.priceHistory, [id]: [{ t: new Date().toISOString(), p: market.currentYesPrice }] },
      });
      return { ok: true, value: market };
    },
    [commit],
  );

  const updateMarket: Store["updateMarket"] = useCallback(
    (id, patch) => {
      const s = ref.current;
      if (!s.markets.some((m) => m.id === id)) return { ok: false, error: "Market not found." };
      commit({ ...s, markets: s.markets.map((m) => (m.id === id ? { ...m, ...patch, id: m.id } : m)) });
      return { ok: true, value: null };
    },
    [commit],
  );

  const updateEvent: Store["updateEvent"] = useCallback(
    (id, patch) => {
      const s = ref.current;
      if (!s.events.some((e) => e.id === id)) return { ok: false, error: "Event not found." };
      commit({ ...s, events: s.events.map((e) => (e.id === id ? { ...e, ...patch, id: e.id } : e)) });
      return { ok: true, value: null };
    },
    [commit],
  );

  const closeMarket: Store["closeMarket"] = useCallback(
    (id) => {
      const r = closeMarketFn(ref.current, id);
      if (!r.ok) return r;
      commit(r.value);
      return { ok: true, value: null };
    },
    [commit],
  );

  const resolveMarket: Store["resolveMarket"] = useCallback(
    (id, outcome, note, evidence) => {
      const r = resolveMarketFn(ref.current, id, outcome, note, evidence);
      if (!r.ok) return r;
      commit(r.value.state);
      const paid = r.value.payouts.reduce((a, p) => a + p.amount, 0);
      return { ok: true, value: { paid, winners: r.value.payouts.length } };
    },
    [commit],
  );

  const resolveEvent: Store["resolveEvent"] = useCallback(
    (eventId, winningMarketId, note) => {
      let s = ref.current;
      const members = s.markets.filter(
        (m) => m.eventId === eventId && m.status !== "resolved-yes" && m.status !== "resolved-no",
      );
      if (members.length === 0) return { ok: false, error: "No unresolved markets in this event." };
      let paid = 0;
      for (const m of members) {
        const outcome: Side = m.id === winningMarketId ? "yes" : "no";
        const r = resolveMarketFn(s, m.id, outcome, note);
        if (!r.ok) return r;
        s = r.value.state;
        paid += r.value.payouts.reduce((a, p) => a + p.amount, 0);
      }
      commit(s);
      return { ok: true, value: { paid } };
    },
    [commit],
  );

  const resetDemo = useCallback(() => {
    const keepUser = ref.current.users.find((u) => u.id === ref.current.currentUserId && !u.isDemo);
    const fresh = buildSeedState();
    if (keepUser) {
      fresh.users.push({ ...keepUser, playBalance: STARTING_BALANCE, totalFunded: STARTING_BALANCE, lastResetDate: null });
      fresh.currentUserId = keepUser.id;
    }
    commit(fresh);
  }, [commit]);

  const value: Store = {
    ready,
    state,
    currentUser,
    signUp,
    signOut,
    trade,
    dailyReset,
    createMarket,
    updateMarket,
    updateEvent,
    closeMarket,
    resolveMarket,
    resolveEvent,
    resetDemo,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside <StoreProvider>");
  return ctx;
}
