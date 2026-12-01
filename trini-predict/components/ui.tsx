"use client";

import type { Market, MarketStatus } from "@/types";
import { fmtDate, statusLabel } from "@/lib/markets";

export function Loading() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="card h-36 animate-pulse bg-white/60" />
      ))}
    </div>
  );
}

export function StatusBadge({ status }: { status: MarketStatus }) {
  const cls =
    status === "open"
      ? "bg-sea-50 text-sea-700"
      : status === "closed"
        ? "bg-sun-100 text-ink-900"
        : status === "resolved-yes"
          ? "bg-yes-50 text-yes"
          : "bg-no-50 text-no";
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${cls}`}>{statusLabel(status)}</span>;
}

export function ChanceBar({ yes }: { yes: number }) {
  return (
    <div className="flex h-2 w-full overflow-hidden rounded-full bg-no-50" aria-hidden>
      <div className="h-full bg-yes" style={{ width: `${Math.max(0, Math.min(100, yes))}%` }} />
    </div>
  );
}

export function PlaceholderBanner({ items }: { items?: string[] }) {
  if (!items || items.length === 0) return null;
  return (
    <details className="rounded-xl border border-sun-400/50 bg-sun-100 px-4 py-3 text-sm">
      <summary className="cursor-pointer font-semibold">
        Demo placeholder — {items.length} fact{items.length > 1 ? "s" : ""} must be checked before real use
      </summary>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-600">
        {items.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
    </details>
  );
}

/** The four plain-language fields every market must show. */
export function ResolutionPanel({ market }: { market: Pick<Market, "question" | "resolutionCriteria" | "resolutionSource" | "resolutionDate" | "closesAt" | "keyFacts"> }) {
  return (
    <section className="card p-5">
      <h2 className="text-base font-bold">How this market resolves</h2>
      <dl className="mt-3 space-y-4 text-sm">
        <div>
          <dt className="label">The exact question</dt>
          <dd className="font-medium">{market.question}</dd>
        </div>
        <div>
          <dt className="label">How it will be resolved</dt>
          <dd className="leading-relaxed text-ink-900">{market.resolutionCriteria}</dd>
        </div>
        <div>
          <dt className="label">Resolution source</dt>
          <dd>{market.resolutionSource}</dd>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <dt className="label">Resolution date</dt>
            <dd className="font-semibold">{fmtDate(market.resolutionDate)}</dd>
          </div>
          <div>
            <dt className="label">Trading closes</dt>
            <dd className="font-semibold">{fmtDate(market.closesAt)}</dd>
          </div>
        </div>
        {market.keyFacts && market.keyFacts.length > 0 && (
          <div>
            <dt className="label">Key facts</dt>
            <dd>
              <ul className="divide-y divide-black/5 rounded-xl border border-black/5">
                {market.keyFacts.map((f) => (
                  <li key={f.label} className="flex flex-col gap-0.5 px-3 py-2 sm:flex-row sm:justify-between sm:gap-4">
                    <span className="text-ink-600">{f.label}</span>
                    <span className="font-medium sm:text-right">{f.value}</span>
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        )}
      </dl>
    </section>
  );
}
