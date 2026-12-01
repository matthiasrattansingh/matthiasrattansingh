"use client";

// Shared multi-user data layer backed by Supabase.
// - Everyone reads the same markets / events (live via Realtime).
// - The signed-in user's profile, positions, trades and payouts are loaded per user.
// - Every write is a Postgres function (place_trade, daily_reset, admin_*) that
//   re-checks all rules server-side; the browser cannot write tables directly.
// The state keeps the AppState shape so the pure helpers in lib/trades.ts
// (previews, P/L) work unchanged.

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import type { AppState, Market, PriceEvidence, Side, User } from "@/types";
import { supabase } from "@/lib/supabase";
import { marketPatchToJson, toEvent, toMarket, toPayout, toPosition, toTrade, toUser } from "@/lib/db";
import type { Result, TradeRequest } from "@/lib/trades";

const empty: AppState = {
  version: 1,
  users: [],
  markets: [],
  events: [],
  trades: [],
  positions: [],
  payouts: [],
  priceHistory: {},
  currentUserId: null,
};

const fail = (e: { message?: string } | null | undefined, fallback = "Something went wrong. Please try again."): { ok: false; error: string } => ({
  ok: false,
  error: cleanError(e?.message) || fallback,
});

function cleanError(msg?: string): string {
  if (!msg) return "";
  if (/Database error saving new user/i.test(msg)) return "Couldn't create the account — the display name may be taken. Try another.";
  if (/Email not confirmed/i.test(msg)) return "Please confirm your email first — check your inbox for the link, then sign in.";
  if (/Invalid login credentials/i.test(msg)) return "Email or password is incorrect.";
  return msg;
}

interface Store {
  ready: boolean;
  error: string | null;
  state: AppState;
  currentUser: User | null;
  email: string | null;
  isAdmin: boolean;
  signUp: (p: { email: string; password: string; displayName: string; is18Confirmed: boolean }) => Promise<Result<{ needsConfirmation: boolean }>>;
  signIn: (email: string, password: string) => Promise<Result<null>>;
  signOut: () => Promise<void>;
  trade: (req: Omit<TradeRequest, "userId">) => Promise<Result<{ newBalance: number }>>;
  dailyReset: () => Promise<Result<null>>;
  createMarket: (m: Market) => Promise<Result<Market>>;
  updateMarket: (id: string, patch: Partial<Market>) => Promise<Result<null>>;
  closeMarket: (id: string) => Promise<Result<null>>;
  resolveMarket: (id: string, outcome: Side, note: string, evidence?: PriceEvidence | null) => Promise<Result<{ paid: number }>>;
  resolveEvent: (eventId: string, winningMarketId: string | null, note: string) => Promise<Result<{ paid: number }>>;
  refreshMarkets: () => Promise<void>;
}

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(empty);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const uidRef = useRef<string | null>(null);

  const refreshMarkets = useCallback(async () => {
    const sb = supabase();
    const [m, e] = await Promise.all([
      sb.from("markets").select("*").eq("hidden", false).order("created_at", { ascending: true }),
      sb.from("market_events").select("*"),
    ]);
    if (m.error || e.error) {
      setError("Couldn't load markets. Check your connection and refresh.");
      return;
    }
    setError(null);
    setState((s) => ({ ...s, markets: (m.data ?? []).map(toMarket), events: (e.data ?? []).map(toEvent) }));
  }, []);

  const refreshMe = useCallback(async (uid: string | null) => {
    uidRef.current = uid;
    if (!uid) {
      setIsAdmin(false);
      setState((s) => ({ ...s, users: [], trades: [], positions: [], payouts: [], currentUserId: null }));
      return;
    }
    const sb = supabase();
    const [p, pos, tr, po] = await Promise.all([
      sb.from("profiles").select("*").eq("id", uid).maybeSingle(),
      sb.from("positions").select("*").eq("user_id", uid),
      sb.from("trades").select("*").eq("user_id", uid).order("created_at", { ascending: false }).limit(500),
      sb.from("payouts").select("*").eq("user_id", uid),
    ]);
    if (uidRef.current !== uid) return; // signed out / switched meanwhile
    setIsAdmin(!!p.data?.is_admin);
    setState((s) => ({
      ...s,
      users: p.data ? [toUser(p.data)] : [],
      currentUserId: p.data ? uid : null,
      positions: (pos.data ?? []).map(toPosition),
      trades: (tr.data ?? []).map(toTrade),
      payouts: (po.data ?? []).map(toPayout),
    }));
  }, []);

  // Initial load + auth listener + live market prices.
  useEffect(() => {
    const sb = supabase();
    let cancelled = false;
    (async () => {
      const { data } = await sb.auth.getSession();
      if (cancelled) return;
      setSession(data.session);
      await Promise.all([refreshMarkets(), refreshMe(data.session?.user.id ?? null)]);
      if (!cancelled) setReady(true);
    })();
    const { data: sub } = sb.auth.onAuthStateChange((_evt, s) => {
      setSession(s);
      if ((s?.user.id ?? null) !== uidRef.current) void refreshMe(s?.user.id ?? null);
    });
    const channel = sb
      .channel("markets-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "markets" }, (payload) => {
        if (payload.eventType === "DELETE") return;
        const m = toMarket(payload.new);
        if ((payload.new as { hidden?: boolean }).hidden) return;
        setState((s) => {
          const exists = s.markets.some((x) => x.id === m.id);
          return { ...s, markets: exists ? s.markets.map((x) => (x.id === m.id ? m : x)) : [...s.markets, m] };
        });
        // A resolution may have paid us out: refresh our balance.
        if (m.status.startsWith("resolved") && uidRef.current) void refreshMe(uidRef.current);
      })
      .subscribe();
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
      void sb.removeChannel(channel);
    };
  }, [refreshMarkets, refreshMe]);

  const signUp: Store["signUp"] = useCallback(async ({ email, password, displayName, is18Confirmed }) => {
    const name = displayName.trim();
    if (name.length < 2 || name.length > 24) return { ok: false, error: "Choose a display name of 2–24 characters." };
    if (!is18Confirmed) return { ok: false, error: "You must confirm you are 18 or older to join." };
    if (password.length < 8) return { ok: false, error: "Use a password of at least 8 characters." };
    const sb = supabase();
    const avail = await sb.rpc("display_name_available", { p_name: name });
    if (avail.error) return fail(avail.error);
    if (!avail.data) return { ok: false, error: "That display name is taken — try another." };
    const { data, error: err } = await sb.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { display_name: name, is_18_confirmed: true },
        emailRedirectTo: typeof window !== "undefined" ? `${window.location.origin}/join` : undefined,
      },
    });
    if (err) return fail(err);
    // Supabase returns a user with no identities when the email is already registered.
    if (data.user && data.user.identities && data.user.identities.length === 0) {
      return { ok: false, error: "An account with that email already exists — sign in instead." };
    }
    return { ok: true, value: { needsConfirmation: !data.session } };
  }, []);

  const signIn: Store["signIn"] = useCallback(async (email, password) => {
    const { error: err } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
    if (err) return fail(err);
    return { ok: true, value: null };
  }, []);

  const signOut = useCallback(async () => {
    await supabase().auth.signOut();
    await refreshMe(null);
  }, [refreshMe]);

  const trade: Store["trade"] = useCallback(
    async (req) => {
      const { data, error: err } = await supabase().rpc("place_trade", {
        p_market_id: req.marketId,
        p_side: req.side,
        p_action: req.action,
        p_shares: req.shares,
      });
      if (err) return fail(err);
      await Promise.all([refreshMe(uidRef.current), refreshMarkets()]);
      return { ok: true, value: { newBalance: Number((data as { new_balance: number }).new_balance) } };
    },
    [refreshMe, refreshMarkets],
  );

  const dailyReset: Store["dailyReset"] = useCallback(async () => {
    const { error: err } = await supabase().rpc("daily_reset");
    if (err) return fail(err);
    await refreshMe(uidRef.current);
    return { ok: true, value: null };
  }, [refreshMe]);

  const createMarket: Store["createMarket"] = useCallback(
    async (m) => {
      const { data, error: err } = await supabase().rpc("admin_create_market", { p: marketPatchToJson(m) });
      if (err) return fail(err);
      await refreshMarkets();
      return { ok: true, value: { ...m, id: String(data), slug: String(data) } };
    },
    [refreshMarkets],
  );

  const updateMarket: Store["updateMarket"] = useCallback(
    async (id, patch) => {
      const { error: err } = await supabase().rpc("admin_update_market", { p_id: id, p: marketPatchToJson(patch) });
      if (err) return fail(err);
      await refreshMarkets();
      return { ok: true, value: null };
    },
    [refreshMarkets],
  );

  const closeMarket: Store["closeMarket"] = useCallback(
    async (id) => {
      const { error: err } = await supabase().rpc("admin_close_market", { p_id: id });
      if (err) return fail(err);
      await refreshMarkets();
      return { ok: true, value: null };
    },
    [refreshMarkets],
  );

  const resolveMarket: Store["resolveMarket"] = useCallback(
    async (id, outcome, note, evidence) => {
      const { data, error: err } = await supabase().rpc("admin_resolve_market", {
        p_id: id,
        p_outcome: outcome,
        p_note: note,
        p_evidence: evidence ?? null,
      });
      if (err) return fail(err);
      await Promise.all([refreshMarkets(), refreshMe(uidRef.current)]);
      return { ok: true, value: { paid: Number(data) } };
    },
    [refreshMarkets, refreshMe],
  );

  const resolveEvent: Store["resolveEvent"] = useCallback(
    async (eventId, winningMarketId, note) => {
      const { data, error: err } = await supabase().rpc("admin_resolve_event", {
        p_event_id: eventId,
        p_winner: winningMarketId ?? "",
        p_note: note,
      });
      if (err) return fail(err);
      await Promise.all([refreshMarkets(), refreshMe(uidRef.current)]);
      return { ok: true, value: { paid: Number(data) } };
    },
    [refreshMarkets, refreshMe],
  );

  const currentUser = state.users.find((u) => u.id === state.currentUserId) ?? null;

  const value: Store = {
    ready,
    error,
    state,
    currentUser,
    email: session?.user.email ?? null,
    isAdmin,
    signUp,
    signIn,
    signOut,
    trade,
    dailyReset,
    createMarket,
    updateMarket,
    closeMarket,
    resolveMarket,
    resolveEvent,
    refreshMarkets,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside <StoreProvider>");
  return ctx;
}

