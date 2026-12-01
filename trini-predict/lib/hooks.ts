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
      .select("*, profiles(display_name)")
      .eq("market_id", marketId)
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
