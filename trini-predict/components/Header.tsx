"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { fmtPoints } from "@/lib/markets";

const NAV = [
  { href: "/", label: "Markets" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/admin", label: "Admin" },
];

export default function Header() {
  const { currentUser, ready } = useStore();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <header className="sticky top-0 z-20 border-b border-black/5 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 font-extrabold tracking-tight">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-sea-600 text-white">TP</span>
          <span className="text-lg">
            Trini <span className="text-sea-600">Predict</span>
          </span>
        </Link>
        <span className="hidden rounded-full bg-sun-100 px-2 py-0.5 text-[11px] font-semibold text-ink-600 sm:inline">
          Play money
        </span>
        <nav className="ml-6 hidden items-center gap-1 md:flex">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
                isActive(n.href) ? "bg-sea-50 text-sea-700" : "text-ink-600 hover:bg-black/5"
              }`}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {ready && currentUser ? (
            <Link href="/portfolio" className="rounded-xl bg-sea-50 px-3 py-1.5 text-right leading-tight">
              <div className="text-[11px] text-ink-600">{currentUser.displayName}</div>
              <div className="text-sm font-bold text-sea-700">{fmtPoints(currentUser.playBalance)}</div>
            </Link>
          ) : ready ? (
            <Link href="/join" className="btn-primary">
              Join<span className="hidden sm:inline">&nbsp;— 1,000 free play points</span>
            </Link>
          ) : null}
          <button
            className="btn-ghost md:hidden"
            aria-label="Menu"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            ☰
          </button>
        </div>
      </div>
      {open && (
        <nav className="border-t border-black/5 px-4 py-2 md:hidden">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              onClick={() => setOpen(false)}
              className={`block rounded-lg px-3 py-2 text-sm font-medium ${
                isActive(n.href) ? "bg-sea-50 text-sea-700" : "text-ink-600"
              }`}
            >
              {n.label}
            </Link>
          ))}
          <Link href="/responsible" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 text-sm text-ink-600">
            Responsible play
          </Link>
        </nav>
      )}
    </header>
  );
}
