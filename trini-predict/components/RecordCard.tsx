"use client";

import type { UserRecord } from "@/lib/skill";
import { badgesFor, seasonLabel, tierFor } from "@/lib/skill";

export default function RecordCard({ record }: { record: UserRecord | null }) {
  const r = record;
  const tier = tierFor(r?.season_skill ?? 0);
  const acc = r && r.calls > 0 ? Math.round((r.correct / r.calls) * 100) : null;
  const badges = badgesFor(r);
  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">Your record</h2>
          <p className="text-xs text-ink-600">Credits reward being right against the crowd — not trading more. No cash value.</p>
        </div>
        <span className="rounded-full bg-sea-50 px-3 py-1 text-sm font-bold text-sea-700">
          {tier.emoji} {tier.name} · {seasonLabel()}
        </span>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Season credits" value={signed(r?.season_skill ?? 0)} tone={(r?.season_skill ?? 0) >= 0 ? "text-yes" : "text-no"} />
        <Stat label="Season record" value={`${r?.season_correct ?? 0}–${(r?.season_calls ?? 0) - (r?.season_correct ?? 0)}`} />
        <Stat label="All-time accuracy" value={acc === null ? "—" : `${acc}%`} />
        <Stat label="All-time credits" value={signed(r?.skill ?? 0)} />
      </div>
      {r && r.best_score !== null && r.best_score > 0 && r.best_question && (
        <p className="mt-3 text-sm text-ink-600">
          Best call: <strong className="text-ink-900">{r.best_side?.toUpperCase()}</strong> at {Math.round(r.best_entry ?? 0)}c on “{r.best_question}” (+{Math.round(r.best_score)})
        </p>
      )}
      {(!r || r.calls === 0) && (
        <p className="mt-3 text-sm text-ink-600">
          No calls scored yet. Each market you hold when it resolves becomes one call. The daily markets resolve every day.
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {badges.map((b) => (
          <span
            key={b.name}
            title={b.how}
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${b.earned ? "border-sea-500/40 bg-sea-50 text-sea-700" : "border-black/10 text-ink-400"}`}
          >
            {b.emoji} {b.name}
            {!b.earned && <span className="font-normal"> · {b.how}</span>}
          </span>
        ))}
      </div>
    </section>
  );
}

function signed(n: number) {
  const v = Math.round(n);
  return `${v > 0 ? "+" : ""}${v}`;
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-xl bg-black/[0.03] p-3">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">{label}</div>
      <div className={`text-xl font-extrabold ${tone ?? ""}`}>{value}</div>
    </div>
  );
}
