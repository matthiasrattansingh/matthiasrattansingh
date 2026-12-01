"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useStore } from "@/lib/store";
import { categoryEmoji, fmtChance, fmtDate, fmtDateTime, fmtPoints, fmtPrice, fmtTT, sidePrice } from "@/lib/markets";
import { ChanceBar, Loading, PlaceholderBanner, ResolutionPanel, StatusBadge } from "@/components/ui";
import PriceChart from "@/components/PriceChart";
import TradeBox from "@/components/TradeBox";
import { getPosition } from "@/lib/trades";

export default function MarketPage() {
  const { id } = useParams<{ id: string }>();
  const { state, ready, currentUser } = useStore();
  if (!ready) return <Loading />;
  const market = state.markets.find((m) => m.id === id || m.slug === id);
  if (!market) {
    return (
      <div className="card p-8 text-center">
        <p className="font-semibold">We couldn&apos;t find that market.</p>
        <Link href="/" className="btn-primary mt-4">Back to all markets</Link>
      </div>
    );
  }
  const event = market.eventId ? state.events.find((e) => e.id === market.eventId) : null;
  const recent = state.trades.filter((t) => t.marketId === market.id).slice(0, 12);
  const userName = (uid: string) => state.users.find((u) => u.id === uid)?.displayName ?? "Someone";
  const pos = currentUser ? getPosition(state, currentUser.id, market.id) : null;

  return (
    <div className="space-y-6">
      <nav className="text-sm text-ink-600">
        <Link href="/" className="hover:text-sea-700">Markets</Link> <span className="text-ink-400">/</span>{" "}
        {categoryEmoji(market.category)} {market.category}
        {event && (
          <>
            {" "}<span className="text-ink-400">/</span>{" "}
            <Link href={`/event/${event.id}`} className="hover:text-sea-700">{event.title}</Link>
          </>
        )}
      </nav>

      <header className="flex items-start gap-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-sea-50 text-3xl">{market.imageEmoji}</span>
        <div>
          <h1 className="text-2xl font-extrabold leading-tight sm:text-3xl">{market.question}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-ink-600">
            <StatusBadge status={market.status} />
            <span>Resolves {fmtDate(market.resolutionDate)}</span>
            <span>· {market.volume.toLocaleString()} shares traded</span>
          </div>
        </div>
      </header>

      <PlaceholderBanner items={market.placeholders} />

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <section className="card p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="text-sm text-ink-600">Yes</div>
                <div className="text-3xl font-extrabold sm:text-4xl">{fmtChance(sidePrice(market, "yes"))}</div>
              </div>
              <div className="text-right">
                <div className="text-sm text-ink-600">No</div>
                <div className="text-xl font-bold text-no">{fmtChance(sidePrice(market, "no"))}</div>
              </div>
            </div>
            <div className="mt-3"><ChanceBar yes={market.currentYesPrice} /></div>
            <div className="mt-4"><PriceChart points={state.priceHistory[market.id] ?? []} /></div>
            <p className="mt-2 text-sm text-ink-600">{market.description}</p>
            <p className="mt-1 text-xs text-ink-400">{market.liquidityNote}</p>
          </section>

          {market.resolutionNote && (
            <section className={`card border-l-4 p-5 ${market.status === "resolved-yes" ? "border-l-yes" : "border-l-no"}`}>
              <h2 className="text-base font-bold">Resolution note</h2>
              <p className="mt-1 whitespace-pre-line text-sm">{market.resolutionNote}</p>
              {market.resolvedAt && <p className="mt-2 text-xs text-ink-400">Resolved {fmtDateTime(market.resolvedAt)}</p>}
              {market.priceEvidence?.photoDataUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={market.priceEvidence.photoDataUrl} alt="Price evidence" className="mt-3 max-h-64 rounded-xl border" />
              )}
            </section>
          )}

          <ResolutionPanel market={market} />

          {market.priceCheck && (
            <section className="card p-5 text-sm">
              <h2 className="text-base font-bold">Observed-price method</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <Fact label="TT$ benchmark" value={fmtTT(market.priceCheck.benchmarkTT)} />
                <Fact label="Exact check date" value={fmtDate(market.priceCheck.checkDate)} />
                <Fact label="Method" value="Median of 3 named vendors" />
              </div>
              {market.priceCheck.launchMedianTT != null && (
                <p className="mt-3">
                  Launch-date median: <strong>{fmtTT(market.priceCheck.launchMedianTT)}</strong>
                  {market.priceCheck.launchDate && <> (recorded {fmtDate(market.priceCheck.launchDate)})</>}
                </p>
              )}
              <p className="mt-3 text-ink-600">Item checked: {market.priceCheck.item}.</p>
              <h3 className="label mt-4">The 3 vendors</h3>
              <ul className="divide-y divide-black/5 rounded-xl border border-black/5">
                {market.priceCheck.vendors.map((v) => (
                  <li key={v.label} className="px-3 py-2">
                    <span className="font-semibold">{v.label}:</span> {v.name} — <span className="text-ink-600">{v.location}</span>
                  </li>
                ))}
              </ul>
              <h3 className="label mt-4">Evidence recorded at resolution</h3>
              {market.priceEvidence ? (
                <ul className="space-y-1">
                  <li>Check date: {fmtDate(market.priceEvidence.checkDate)}</li>
                  {market.priceEvidence.observations.map((o) => (
                    <li key={o.vendorLabel}>
                      {o.vendorLabel} ({o.vendorName}): <strong>{fmtTT(o.priceTT)}</strong> {o.note && <span className="text-ink-600">— {o.note}</span>}
                    </li>
                  ))}
                  <li>Median: <strong>{fmtTT(market.priceEvidence.medianTT)}</strong></li>
                  <li>Checked by: {market.priceEvidence.checkedBy} ({market.priceEvidence.method})</li>
                </ul>
              ) : (
                <p className="text-ink-600">
                  Not yet checked. On the check date Admin records: the check date, each vendor&apos;s observed price, who checked it,
                  how (in person / posted price photo), and an optional photo of the price.
                </p>
              )}
            </section>
          )}

          <section className="card p-5">
            <h2 className="text-base font-bold">Recent trades</h2>
            {recent.length === 0 ? (
              <p className="mt-2 text-sm text-ink-600">No trades yet. Be the first to say what you think — the price will move with you.</p>
            ) : (
              <ul className="mt-3 divide-y divide-black/5 text-sm">
                {recent.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 py-2">
                    <span>
                      <strong>{userName(t.userId)}</strong> {t.action === "buy" ? "bought" : "sold"} {t.shares}{" "}
                      <span className={t.side === "yes" ? "font-semibold text-yes" : "font-semibold text-no"}>{t.side.toUpperCase()}</span> at {fmtPrice(t.priceAtTrade)}
                    </span>
                    <span className="shrink-0 text-xs text-ink-400">{fmtDateTime(t.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <TradeBox market={market} />
          {pos && pos.yesShares + pos.noShares > 0 && (
            <div className="card p-4 text-sm">
              <h3 className="font-bold">Your position</h3>
              {pos.yesShares > 0 && <p className="mt-1">{pos.yesShares} YES @ avg {fmtPrice(pos.averagePrice.yes)}</p>}
              {pos.noShares > 0 && <p className="mt-1">{pos.noShares} NO @ avg {fmtPrice(pos.averagePrice.no)}</p>}
              <p className="mt-1 text-ink-600">
                Pays {fmtPoints(pos.yesShares)} if YES · {fmtPoints(pos.noShares)} if NO.
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-black/[0.03] p-3">
      <div className="label">{label}</div>
      <div className="font-bold">{value}</div>
    </div>
  );
}
