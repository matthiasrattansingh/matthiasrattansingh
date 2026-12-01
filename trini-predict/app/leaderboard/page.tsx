"use client";

import Link from "next/link";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { fmtPoints, fmtSignedPoints } from "@/lib/markets";
import { useLeaderboard, useSeasonLeaderboard } from "@/lib/hooks";
import { SKILL_RULE, TIERS, seasonLabel, tierFor } from "@/lib/skill";
import { Loading } from "@/components/ui";

export default function LeaderboardPage() {
  const { state, ready, currentUser } = useStore();
  const [tab, setTab] = useState<"season" | "profit">("season");
  const version = state.markets.reduce((a, m) => a + m.currentYesPrice * 7 + m.volume + (m.status.startsWith("resolved") ? 1000 : 0), 0);
  const profit = useLeaderboard(version);
  const season = useSeasonLeaderboard(version);
  if (!ready || profit.loading || season.loading) return <Loading />;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold">Leaderboard</h1>
        <p className="text-sm text-ink-600">Credits and play points are bragging rights only — no prizes, no cash value.</p>
      </div>
      <div className="inline-grid grid-cols-2 gap-1 rounded-xl bg-black/5 p-1 text-sm font-semibold">
        <button onClick={() => setTab("season")} className={`rounded-lg px-4 py-1.5 ${tab === "season" ? "bg-white shadow-sm" : "text-ink-600"}`}>
          {seasonLabel()} season
        </button>
        <button onClick={() => setTab("profit")} className={`rounded-lg px-4 py-1.5 ${tab === "profit" ? "bg-white shadow-sm" : "text-ink-600"}`}>
          All-time play profit
        </button>
      </div>

      {tab === "season" ? (
        <>
          <p className="text-sm text-ink-600">{SKILL_RULE} The board resets at the start of every month.</p>
          <div className="flex flex-wrap gap-2 text-xs text-ink-600">
            {TIERS.map((t) => (
              <span key={t.name} className="rounded-full bg-white px-3 py-1 shadow-sm">
                {t.emoji} {t.name}{Number.isFinite(t.min) ? ` · ${t.min}+` : ""}
              </span>
            ))}
          </div>
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm">
              <thead className="text-left text-xs uppercase text-ink-400">
                <tr>
                  <th className="px-4 py-3">#</th>
                  <th>Predictor</th>
                  <th className="text-right">Record</th>
                  <th className="text-right">Best call</th>
                  <th className="px-4 text-right">Credits</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5">
                {season.rows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-ink-600">
                      No calls scored yet this month. Hold a market when it resolves — the daily markets resolve every day.
                    </td>
                  </tr>
                )}
                {season.rows.map((r, i) => {
                  const me = r.userId === currentUser?.id;
                  const t = tierFor(r.skill);
                  return (
                    <tr key={r.userId} className={me ? "bg-sea-50" : ""}>
                      <td className="px-4 py-3 font-bold text-ink-400">{i + 1}</td>
                      <td className="font-semibold">
                        <span title={t.name}>{t.emoji}</span> {r.displayName}
                        {me && <span className="ml-1 rounded-full bg-sea-600 px-2 py-0.5 text-[10px] text-white">You</span>}
                        {r.isDemo && <span className="ml-1 text-xs font-normal text-ink-400">demo</span>}
                      </td>
                      <td className="text-right">{r.correct}–{r.calls - r.correct}</td>
                      <td className="text-right">{r.best > 0 ? `+${Math.round(r.best)}` : "—"}</td>
                      <td className={`px-4 text-right font-bold ${r.skill > 0 ? "text-yes" : r.skill < 0 ? "text-no" : ""}`}>
                        {r.skill > 0 ? "+" : ""}{Math.round(r.skill)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-ink-600">
            Balance plus open positions at today&apos;s prices, minus every play point received (including daily resets).
          </p>
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm">
              <thead className="text-left text-xs uppercase text-ink-400">
                <tr>
                  <th className="px-4 py-3">#</th>
                  <th>Predictor</th>
                  <th className="text-right">Total</th>
                  <th className="text-right">Trades</th>
                  <th className="px-4 text-right">Play profit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5">
                {profit.rows.map((r, i) => {
                  const me = r.userId === currentUser?.id;
                  return (
                    <tr key={r.userId} className={me ? "bg-sea-50" : ""}>
                      <td className="px-4 py-3 font-bold text-ink-400">{i + 1}</td>
                      <td className="font-semibold">
                        {r.displayName} {me && <span className="ml-1 rounded-full bg-sea-600 px-2 py-0.5 text-[10px] text-white">You</span>}
                        {r.isDemo && <span className="ml-1 text-xs font-normal text-ink-400">demo</span>}
                      </td>
                      <td className="text-right">{fmtPoints(r.netWorth)}</td>
                      <td className="text-right">{r.trades}</td>
                      <td className={`px-4 text-right font-bold ${r.profit > 0 ? "text-yes" : r.profit < 0 ? "text-no" : ""}`}>
                        {fmtSignedPoints(r.profit)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {!currentUser && (
        <p className="text-sm text-ink-600">
          You&apos;re not on the board yet. <Link href="/join" className="font-semibold text-sea-700 underline">Join with 1,000 play points</Link> and
          make your first call.
        </p>
      )}
    </div>
  );
}
