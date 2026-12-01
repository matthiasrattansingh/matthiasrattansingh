"use client";

import Link from "next/link";
import { useStore } from "@/lib/store";
import { fmtPoints, fmtSignedPoints } from "@/lib/markets";
import { useLeaderboard } from "@/lib/hooks";
import { Loading } from "@/components/ui";

export default function LeaderboardPage() {
  const { state, ready, currentUser } = useStore();
  // Re-rank whenever any market price moves.
  const version = state.markets.reduce((a, m) => a + m.currentYesPrice * 7 + m.volume, 0);
  const { rows, loading } = useLeaderboard(version);
  if (!ready || loading) return <Loading />;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold">Leaderboard</h1>
        <p className="text-sm text-ink-600">
          Ranked by play profit: balance plus open positions at today&apos;s prices, minus every play point received (including daily
          resets). Shows everyone who has made at least one trade. Bragging rights only — no prizes.
        </p>
      </div>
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
            {rows.map((r, i) => {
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
      {!currentUser ? (
        <p className="text-sm text-ink-600">
          You&apos;re not on the board yet. <Link href="/join" className="font-semibold text-sea-700 underline">Join with 1,000 play points</Link> and
          make your first prediction.
        </p>
      ) : (
        !rows.some((r) => r.userId === currentUser.id) && (
          <p className="text-sm text-ink-600">Make your first prediction to appear on the board.</p>
        )
      )}
    </div>
  );
}
