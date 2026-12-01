"use client";

import Link from "next/link";
import type { Market, MarketEvent } from "@/types";
import { fmtDate, fmtPrice, sidePrice } from "@/lib/markets";
import { ChanceBar, StatusBadge } from "@/components/ui";

export function MarketCard({ market }: { market: Market }) {
  const yes = market.currentYesPrice;
  return (
    <Link href={`/market/${market.id}`} className="card group flex flex-col gap-3 p-4 transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sea-50 text-xl">{market.imageEmoji}</span>
        <h3 className="font-semibold leading-snug group-hover:text-sea-700">{market.question}</h3>
      </div>
      <div className="mt-auto">
        <div className="mb-1.5 flex items-end justify-between">
          <span className="text-2xl font-extrabold text-ink-900">
            {Math.round(yes)}%<span className="ml-1 text-xs font-medium text-ink-600">chance</span>
          </span>
          <StatusBadge status={market.status} />
        </div>
        <ChanceBar yes={yes} />
        <div className="mt-3 grid grid-cols-2 gap-2 text-sm font-semibold">
          <span className="rounded-lg bg-yes-50 py-1.5 text-center text-yes">Yes {fmtPrice(sidePrice(market, "yes"))}</span>
          <span className="rounded-lg bg-no-50 py-1.5 text-center text-no">No {fmtPrice(sidePrice(market, "no"))}</span>
        </div>
        <div className="mt-2 flex justify-between text-xs text-ink-400">
          <span>{market.volume.toLocaleString()} shares traded</span>
          <span>Resolves {fmtDate(market.resolutionDate)}</span>
        </div>
      </div>
    </Link>
  );
}

export function EventCard({ event, markets }: { event: MarketEvent; markets: Market[] }) {
  const sorted = [...markets].sort((a, b) => b.currentYesPrice - a.currentYesPrice);
  return (
    <Link href={`/event/${event.id}`} className="card group flex flex-col gap-3 p-4 transition hover:-translate-y-0.5 hover:shadow-md sm:col-span-2">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sun-100 text-xl">{event.imageEmoji}</span>
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">Grouped event · {markets.length} outcomes</div>
          <h3 className="font-semibold leading-snug group-hover:text-sea-700">{event.title}</h3>
        </div>
      </div>
      <ul className="space-y-2">
        {sorted.map((m) => (
          <li key={m.id} className="flex items-center gap-3 text-sm">
            <span className="w-full truncate">{m.outcomeLabel ?? m.question}</span>
            <span className="w-24 shrink-0">
              <ChanceBar yes={m.currentYesPrice} />
            </span>
            <span className="w-12 shrink-0 text-right font-bold">{Math.round(m.currentYesPrice)}%</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-ink-400">One Yes/No market per outcome · Resolves {fmtDate(event.resolutionDate)}</p>
    </Link>
  );
}
