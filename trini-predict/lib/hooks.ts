"use client";

import { useEffect, useState } from "react";
import type { PricePoint, Trade } from "@/types";
import { supabase } from "@/lib/supabase";
import { toPoint, toTrade } from "@/lib/db";

/** Price history for one market. Re-fetches whenever `version` changes (e.g. the live price). */
export function usePriceHistory(marketId: string | undefined, version: unknown): PricePoint[] {
  const [points, setPoints] = useState<PricePoint[]>([]);
  useEffect(() => {
    if (!marketId) return;
    let live = true;
    supabase()
      .from("price_history")
      .select("t,p")
      .eq("market_id", marketId)
      .order("t", { ascending: false })
      .limit(500)
      .then(({ data }) => {
        if (live && data) setPoints(data.map(toPoint).reverse());
      });
    return () => {
      live = false;
    };
  }, [marketId, version]);
  return points;
}

export type TradeWithName = Trade & { displayName?: string };

/** Most recent trades on a market, with the trader's display name. */
export function useMarketTrades(marketId: string | undefined, version: unknown, limit = 12): TradeWithName[] {
  const [trades, setTrades] = useState<TradeWithName[]>([]);
  useEffect(() => {
    if (!marketId) return;
    let live = true;
    supabase()
      .from("trades")
      .select("*, profiles!inner(display_name, hidden)")
      .eq("market_id", marketId)
      .eq("profiles.hidden", false)
      .order("created_at", { ascending: false })
      .limit(limit)
      .then(({ data }) => {
        if (live && data) setTrades(data.map(toTrade));
      });
    return () => {
      live = false;
    };
  }, [marketId, version, limit]);
  return trades;
}

export interface LeaderRow {
  userId: string;
  displayName: string;
  isDemo: boolean;
  netWorth: number;
  profit: number;
  trades: number;
}

export function useLeaderboard(version: unknown): { rows: LeaderRow[]; loading: boolean } {
  const [rows, setRows] = useState<LeaderRow[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true;
    supabase()
      .rpc("get_leaderboard", { p_limit: 100 })
      .then(({ data }) => {
        if (!live) return;
        setRows(
          ((data as Record<string, unknown>[]) ?? []).map((r) => ({
            userId: String(r.user_id),
            displayName: String(r.display_name),
            isDemo: !!r.is_demo,
            netWorth: Number(r.net_worth),
            profit: Number(r.profit),
            trades: Number(r.trades),
          })),
        );
        setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [version]);
  return { rows, loading };
}

export interface SeasonRow {
  userId: string;
  displayName: string;
  isDemo: boolean;
  calls: number;
  correct: number;
  skill: number;
  best: number;
}

/** This month's skill leaderboard (calls resolved this calendar month, Trinidad time). */
export function useSeasonLeaderboard(version: unknown): { rows: SeasonRow[]; loading: boolean } {
  const [rows, setRows] = useState<SeasonRow[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true;
    supabase()
      .rpc("get_season_leaderboard", { p_limit: 100 })
      .then(({ data }) => {
        if (!live) return;
        setRows(
          ((data as Record<string, unknown>[]) ?? []).map((r) => ({
            userId: String(r.user_id),
            displayName: String(r.display_name),
            isDemo: !!r.is_demo,
            calls: Number(r.calls),
            correct: Number(r.correct),
            skill: Number(r.skill),
            best: Number(r.best),
          })),
        );
        setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [version]);
  return { rows, loading };
}

/** A user's call record (all time and this season). */
export function useUserRecord(userId: string | undefined, version: unknown) {
  const [record, setRecord] = useState<import("@/lib/skill").UserRecord | null>(null);
  useEffect(() => {
    if (!userId) return;
    let live = true;
    supabase()
      .rpc("get_user_record", { p_user: userId })
      .then(({ data }) => {
        if (!live || !data) return;
        const d = data as Record<string, unknown>;
        const n = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
        setRecord({
          calls: n(d.calls),
          correct: n(d.correct),
          skill: n(d.skill),
          season_calls: n(d.season_calls),
          season_correct: n(d.season_correct),
          season_skill: n(d.season_skill),
          underdog_wins: n(d.underdog_wins),
          daily_correct: n(d.daily_correct),
          best_score: d.best_score === null ? null : n(d.best_score),
          best_question: (d.best_question as string) ?? null,
          best_entry: d.best_entry === null ? null : n(d.best_entry),
          best_side: (d.best_side as string) ?? null,
        });
      });
    return () => {
      live = false;
    };
  }, [userId, version]);
  return record;
}
