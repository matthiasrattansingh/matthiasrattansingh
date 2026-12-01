"use client";

import Link from "next/link";
import { useStore } from "@/lib/store";
import { CATEGORIES, fmtChance, fmtDate, sidePrice } from "@/lib/markets";
import { EventCard, MarketCard } from "@/components/MarketCard";
import { ChanceBar, Loading } from "@/components/ui";
import PriceChart from "@/components/PriceChart";
import DailyMarkets from "@/components/DailyMarkets";
import { usePriceHistory } from "@/lib/hooks";

export default function HomePage() {
  const { state, ready, error } = useStore();
  // Daily markets get their own section; long-running markets fill the category grids.
  const live = state.markets.filter((m) => (m.status === "open" || m.status === "closed") && !m.series);
  const featured = live.find((m) => m.featured) ?? live[0];
  const resolved = state.markets
    .filter((m) => m.status.startsWith("resolved"))
    .sort((a, b) => (b.resolvedAt ?? "").localeCompare(a.resolvedAt ?? ""))
    .slice(0, 6);
  const featuredHistory = usePriceHistory(featured?.id, featured?.currentYesPrice);

  return (
    <div className="space-y-10">
      <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-sea-600 to-sea-700 px-6 py-8 text-white sm:px-10 sm:py-12">
        <p className="text-sm font-semibold uppercase tracking-widest text-sea-100">Trini Predict · play money</p>
        <h1 className="mt-2 max-w-2xl text-3xl font-extrabold leading-tight sm:text-5xl">What does Trinidad think happens next?</h1>
        <p className="mt-3 max-w-xl text-sea-100">
          Trade Yes or No on CPL cricket, rain, Soca, the price of doubles, energy and public life. The price of a share is the
          crowd&apos;s chance — 64c means about a 64% chance.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/how-it-works" className="btn bg-white text-sea-700 hover:bg-sea-50">How it works</Link>
          <Link href="/responsible" className="btn border border-white/40 text-white hover:bg-white/10">Responsible play</Link>
        </div>
      </section>

      {error && <p className="rounded-xl bg-no-50 px-4 py-3 text-sm text-no">{error}</p>}
      {!ready ? (
        <Loading />
      ) : (
        <>
          {featured && (
            <section>
              <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-ink-600">Featured market</h2>
              <Link href={`/market/${featured.id}`} className="card grid gap-4 p-5 transition hover:shadow-md md:grid-cols-2">
                <div className="flex flex-col gap-3">
                  <div className="flex items-start gap-3">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-sun-100 text-2xl">{featured.imageEmoji}</span>
                    <h3 className="text-xl font-bold leading-snug">{featured.question}</h3>
                  </div>
                  <p className="text-sm text-ink-600">{featured.description}</p>
                  <div className="mt-auto">
                    <div className="text-3xl font-extrabold">{fmtChance(sidePrice(featured, "yes"))}</div>
                    <div className="mt-2"><ChanceBar yes={featured.currentYesPrice} /></div>
                    <p className="mt-2 text-xs text-ink-400">Resolves {fmtDate(featured.resolutionDate)} · {featured.resolutionSource}</p>
                  </div>
                </div>
                <PriceChart points={featuredHistory} />
              </Link>
            </section>
          )}

          <DailyMarkets markets={state.markets} />

          {CATEGORIES.map((cat) => {
            // The featured market is already shown above, so don't repeat it in its category.
            const markets = live.filter((m) => m.category === cat.name && !m.eventId && m.id !== featured?.id);
            const events = state.events.filter((e) => e.category === cat.name);
            const eventBlocks = events
              .map((e) => ({ e, ms: live.filter((m) => m.eventId === e.id) }))
              .filter((x) => x.ms.length > 0);
            if (markets.length === 0 && eventBlocks.length === 0) return null;
            return (
              <section key={cat.name} id={cat.name.toLowerCase().replace(/[^a-z]+/g, "-")}>
                <div className="mb-3 flex items-baseline gap-2">
                  <h2 className="text-xl font-bold">
                    <span className="mr-1.5">{cat.emoji}</span>
                    {cat.name}
                  </h2>
                  <span className="text-sm text-ink-400">{cat.blurb}</span>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {eventBlocks.map(({ e, ms }) => (
                    <EventCard key={e.id} event={e} markets={ms} />
                  ))}
                  {markets.map((m) => (
                    <MarketCard key={m.id} market={m} />
                  ))}
                </div>
              </section>
            );
          })}

          {resolved.length > 0 && (
            <section>
              <h2 className="mb-3 text-xl font-bold">Recently resolved</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {resolved.map((m) => (
                    <MarketCard key={m.id} market={m} />
                  ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
