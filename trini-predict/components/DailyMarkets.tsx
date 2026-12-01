"use client";

import Link from "next/link";
import type { Market } from "@/types";
import { fmtPrice, isTradable, sidePrice } from "@/lib/markets";
import { ChanceBar } from "@/components/ui";

const SERIES_ORDER = ["daily-rain", "daily-heat", "daily-ferry", "daily-brent", "daily-gas"];

function dayKey(m: Market) {
  // Each daily market is for the day after it closes (closes 11:59 PM the night before).
  const d = new Date(new Date(m.closesAt).getTime() + 60 * 60 * 1000);
  return d.toLocaleDateString("en-CA", { timeZone: "America/Port_of_Spain" });
}

function dayLabel(key: string) {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Port_of_Spain" });
  const tomorrow = new Date(Date.now() + 86400_000).toLocaleDateString("en-CA", { timeZone: "America/Port_of_Spain" });
  const words = new Date(`${key}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" });
  if (key === today) return `Today · ${words}`;
  if (key === tomorrow) return `Tomorrow · ${words}`;
  return words;
}

const SHORT: Record<string, string> = {
  "daily-rain": "Rain at Piarco",
  "daily-heat": "32 °C or hotter at Piarco",
  "daily-ferry": "Any Trinidad – Tobago ferry sailing cancelled",
  "daily-brent": "Brent up on the day",
  "daily-gas": "Henry Hub gas up on the day",
};

export default function DailyMarkets({ markets }: { markets: Market[] }) {
  const open = markets.filter((m) => m.series && isTradable(m));
  if (open.length === 0) return null;
  const byDay = new Map<string, Market[]>();
  for (const m of open) {
    const k = dayKey(m);
    byDay.set(k, [...(byDay.get(k) ?? []), m]);
  }
  const days = [...byDay.keys()].sort();

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-baseline gap-2">
        <h2 className="text-xl font-bold">📅 Daily markets</h2>
        <span className="text-sm text-ink-400">New questions open every day · close at 11:59 PM the night before</span>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {days.map((day) => (
          <div key={day} className="card p-4">
            <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-sea-700">{dayLabel(day)}</h3>
            <ul className="divide-y divide-black/5">
              {byDay
                .get(day)!
                .sort((a, b) => SERIES_ORDER.indexOf(a.series ?? "") - SERIES_ORDER.indexOf(b.series ?? ""))
                .map((m) => (
                  <li key={m.id}>
                    <Link href={`/market/${m.id}`} className="flex items-center gap-3 py-2.5 hover:text-sea-700">
                      <span className="text-lg">{m.imageEmoji}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{SHORT[m.series ?? ""] ?? m.question}</span>
                        <span className="mt-1 block w-28"><ChanceBar yes={m.currentYesPrice} /></span>
                      </span>
                      <span className="text-right text-sm">
                        <span className="block font-extrabold">{Math.round(m.currentYesPrice)}%</span>
                        <span className="text-xs text-ink-400">Yes {fmtPrice(sidePrice(m, "yes"))}</span>
                      </span>
                    </Link>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
