"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import type { Market } from "@/types";
import { useStore } from "@/lib/store";
import { fmtChance, fmtDate, fmtPrice, sidePrice } from "@/lib/markets";
import { ChanceBar, Loading, PlaceholderBanner, ResolutionPanel, StatusBadge } from "@/components/ui";
import TradeBox from "@/components/TradeBox";

export default function EventPage() {
  const { id } = useParams<{ id: string }>();
  const { state, ready } = useStore();
  const [selected, setSelected] = useState<{ id: string; side: "yes" | "no" } | null>(null);
  if (!ready) return <Loading />;
  const event = state.events.find((e) => e.id === id);
  if (!event) {
    return (
      <div className="card p-8 text-center">
        <p className="font-semibold">We couldn&apos;t find that event.</p>
        <Link href="/" className="btn-primary mt-4">Back to all markets</Link>
      </div>
    );
  }
  const markets = state.markets.filter((m) => m.eventId === event.id).sort((a, b) => b.currentYesPrice - a.currentYesPrice);
  const total = markets.reduce((a, m) => a + m.currentYesPrice, 0);
  const active: Market | undefined = markets.find((m) => m.id === selected?.id) ?? markets[0];

  return (
    <div className="space-y-6">
      <nav className="text-sm text-ink-600">
        <Link href="/" className="hover:text-sea-700">Markets</Link> <span className="text-ink-400">/</span> {event.category}
      </nav>
      <header className="flex items-start gap-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-sun-100 text-3xl">{event.imageEmoji}</span>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">Grouped event · one Yes/No market per outcome</p>
          <h1 className="text-2xl font-extrabold leading-tight sm:text-3xl">{event.title}</h1>
          <p className="mt-1 text-sm text-ink-600">{event.description}</p>
        </div>
      </header>

      {event.note && <p className="rounded-xl border border-sea-500/20 bg-sea-50 px-4 py-3 text-sm font-medium">{event.note}</p>}
      <PlaceholderBanner items={event.placeholders} />

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <section className="card divide-y divide-black/5">
            {markets.map((m) => (
              <div key={m.id} className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center ${active?.id === m.id ? "bg-sea-50/60" : ""}`}>
                <div className="min-w-0 flex-1">
                  <Link href={`/market/${m.id}`} className="font-semibold hover:text-sea-700">{m.outcomeLabel}</Link>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="w-28"><ChanceBar yes={m.currentYesPrice} /></span>
                    <span className="text-sm font-bold">{fmtChance(sidePrice(m, "yes"))}</span>
                    {m.status !== "open" && <StatusBadge status={m.status} />}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:w-56">
                  <button
                    className="rounded-lg bg-yes-50 py-2 text-sm font-semibold text-yes disabled:opacity-40"
                    disabled={m.status !== "open"}
                    onClick={() => setSelected({ id: m.id, side: "yes" })}
                  >
                    Yes {fmtPrice(sidePrice(m, "yes"))}
                  </button>
                  <button
                    className="rounded-lg bg-no-50 py-2 text-sm font-semibold text-no disabled:opacity-40"
                    disabled={m.status !== "open"}
                    onClick={() => setSelected({ id: m.id, side: "no" })}
                  >
                    No {fmtPrice(sidePrice(m, "no"))}
                  </button>
                </div>
              </div>
            ))}
          </section>
          <p className="text-xs text-ink-400">
            Each song trades on its own, so the chances add up to about {Math.round(total)}% rather than exactly 100%. The gap
            closes as people trade.
          </p>
          <ResolutionPanel
            market={{
              question: event.title,
              resolutionCriteria: event.resolutionCriteria,
              resolutionSource: event.resolutionSource,
              resolutionDate: event.resolutionDate,
              closesAt: event.closesAt,
            }}
          />
        </div>
        <aside className="space-y-3 lg:sticky lg:top-20 lg:self-start">
          {active && (
            <>
              <p className="text-sm text-ink-600">
                Trading: <strong>{active.outcomeLabel}</strong>
              </p>
              <TradeBox
                key={active.id}
                market={active}
                initialMode={selected ? { action: "buy", side: selected.side } : undefined}
              />
              <p className="text-xs text-ink-400">Trading closes {fmtDate(event.closesAt)}.</p>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
