"use client";

import Link from "next/link";
import { useStore } from "@/lib/store";
import { fmtDateTime, fmtPoints, fmtPrice, fmtSignedPoints, sidePrice, statusLabel } from "@/lib/markets";
import { positionCost, positionValue, userNetWorth, userProfit } from "@/lib/trades";
import { Loading } from "@/components/ui";
import JoinForm from "@/components/JoinForm";
import ResetPanel from "@/components/ResetPanel";
import RecordCard from "@/components/RecordCard";
import { useUserRecord } from "@/lib/hooks";

export default function PortfolioPage() {
  const { state, ready, currentUser, signOut, email } = useStore();
  const record = useUserRecord(currentUser?.id, state.payouts.length + state.markets.filter((m) => m.status.startsWith("resolved")).length);
  if (!ready) return <Loading />;
  if (!currentUser) {
    return (
      <div className="mx-auto max-w-md card p-6">
        <h1 className="text-xl font-bold">Your portfolio</h1>
        <p className="mt-1 mb-4 text-sm text-ink-600">Join or sign in — your play balance, positions and trades will show up here.</p>
        <JoinForm />
      </div>
    );
  }

  const marketById = (id: string) => state.markets.find((m) => m.id === id);
  const positions = state.positions.filter((p) => p.userId === currentUser.id && p.yesShares + p.noShares > 0);
  const openPositions = positions.filter((p) => {
    const m = marketById(p.marketId);
    return m && (m.status === "open" || m.status === "closed");
  });
  const settled = positions.filter((p) => {
    const m = marketById(p.marketId);
    return m && m.status.startsWith("resolved");
  });
  const trades = state.trades.filter((t) => t.userId === currentUser.id);
  const payouts = state.payouts.filter((p) => p.userId === currentUser.id);
  const profit = userProfit(state, currentUser.id);
  const openValue = openPositions.reduce((a, p) => a + positionValue(marketById(p.marketId)!, p), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">Your portfolio</h1>
          <p className="text-sm text-ink-600">Signed in as {currentUser.displayName}{email ? ` (${email})` : ""} · 18+ confirmed</p>
        </div>
        <button className="btn-ghost" onClick={signOut}>Sign out</button>
      </div>

      <section className="grid gap-3 sm:grid-cols-4">
        <Stat label="Play balance" value={fmtPoints(currentUser.playBalance)} />
        <Stat label="Open positions (current value)" value={fmtPoints(openValue)} />
        <Stat label="Total (balance + positions)" value={fmtPoints(userNetWorth(state, currentUser.id))} />
        <Stat
          label="Profit / loss"
          value={fmtSignedPoints(profit)}
          tone={profit > 0 ? "text-yes" : profit < 0 ? "text-no" : undefined}
          hint={`vs ${fmtPoints(currentUser.totalFunded)} play points received`}
        />
      </section>

      <RecordCard record={record} />

      <ResetPanel />

      <section className="card p-5">
        <h2 className="text-base font-bold">Open positions</h2>
        {openPositions.length === 0 ? (
          <p className="mt-2 text-sm text-ink-600">
            No positions yet. Pick a market on the <Link href="/" className="font-semibold text-sea-700 underline">home page</Link> to make
            your first prediction.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="text-left text-xs uppercase text-ink-400">
                <tr>
                  <th className="py-2">Market</th>
                  <th>Holding</th>
                  <th>Avg → now</th>
                  <th className="text-right">Value</th>
                  <th className="text-right">P/L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5">
                {openPositions.map((p) => {
                  const m = marketById(p.marketId)!;
                  const value = positionValue(m, p);
                  const pl = value - positionCost(p);
                  return (
                    <tr key={p.marketId}>
                      <td className="py-2 pr-3">
                        <Link href={`/market/${m.id}`} className="font-medium hover:text-sea-700">{m.question}</Link>
                        <div className="text-xs text-ink-400">{statusLabel(m.status)}</div>
                      </td>
                      <td className="whitespace-nowrap">
                        {p.yesShares > 0 && <div className="text-yes">{p.yesShares} YES</div>}
                        {p.noShares > 0 && <div className="text-no">{p.noShares} NO</div>}
                      </td>
                      <td className="whitespace-nowrap">
                        {p.yesShares > 0 && <div>{fmtPrice(p.averagePrice.yes)} → {fmtPrice(sidePrice(m, "yes"))}</div>}
                        {p.noShares > 0 && <div>{fmtPrice(p.averagePrice.no)} → {fmtPrice(sidePrice(m, "no"))}</div>}
                      </td>
                      <td className="text-right">{fmtPoints(value)}</td>
                      <td className={`text-right font-semibold ${pl >= 0 ? "text-yes" : "text-no"}`}>{fmtSignedPoints(pl)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-ink-400">To sell, open the market and choose Sell Yes / Sell No in the trade box.</p>
          </div>
        )}
      </section>

      <section className="card p-5">
        <h2 className="text-base font-bold">Resolved markets</h2>
        {settled.length === 0 ? (
          <p className="mt-2 text-sm text-ink-600">
            Nothing has resolved for you yet. When a market you hold is resolved, the result, the resolution note and your payout
            show up here.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-black/5 text-sm">
            {settled.map((p) => {
              const m = marketById(p.marketId)!;
              const paid = payouts.filter((x) => x.marketId === m.id).reduce((a, x) => a + x.amount, 0);
              const pl = paid - positionCost(p);
              return (
                <li key={m.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <Link href={`/market/${m.id}`} className="font-medium hover:text-sea-700">{m.question}</Link>
                  <span>
                    {statusLabel(m.status)} · paid {fmtPoints(paid)} ·{" "}
                    <span className={pl >= 0 ? "font-semibold text-yes" : "font-semibold text-no"}>{fmtSignedPoints(pl)}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="card p-5">
        <h2 className="text-base font-bold">Trade history</h2>
        {trades.length === 0 ? (
          <p className="mt-2 text-sm text-ink-600">Your trades will be listed here, newest first, with the price you got.</p>
        ) : (
          <ul className="mt-3 divide-y divide-black/5 text-sm">
            {trades.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  {t.action === "buy" ? "Bought" : "Sold"} {t.shares}{" "}
                  <span className={t.side === "yes" ? "font-semibold text-yes" : "font-semibold text-no"}>{t.side.toUpperCase()}</span> @{" "}
                  {fmtPrice(t.priceAtTrade)} ·{" "}
                  <Link href={`/market/${t.marketId}`} className="hover:text-sea-700">{marketById(t.marketId)?.question}</Link>
                </span>
                <span className="text-ink-600">
                  {t.action === "buy" ? "−" : "+"}
                  {fmtPoints(t.totalCost)} · <span className="text-xs text-ink-400">{fmtDateTime(t.createdAt)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value, tone, hint }: { label: string; value: string; tone?: string; hint?: string }) {
  return (
    <div className="card p-4">
      <div className="text-xs font-semibold uppercase tracking-wide text-ink-400">{label}</div>
      <div className={`mt-1 text-xl font-extrabold ${tone ?? ""}`}>{value}</div>
      {hint && <div className="text-xs text-ink-400">{hint}</div>}
    </div>
  );
}
