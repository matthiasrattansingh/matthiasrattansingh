import Link from "next/link";

export const DISCLAIMER =
  "Prototype for education and entertainment. Play money only. Not gambling, not financial advice, and not a real-money betting service.";

export default function Footer() {
  return (
    <footer className="mt-10 border-t border-black/5 bg-white">
      <div className="mx-auto max-w-6xl px-4 py-6 text-sm text-ink-600">
        <p className="rounded-xl bg-sun-100 px-4 py-3 font-medium text-ink-900">{DISCLAIMER}</p>
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
          <Link href="/how-it-works" className="hover:text-sea-700">How it works</Link>
          <Link href="/responsible" className="hover:text-sea-700">Responsible play</Link>
          <Link href="/leaderboard" className="hover:text-sea-700">Leaderboard</Link>
          <Link href="/admin" className="hover:text-sea-700">Admin</Link>
          <span className="ml-auto text-ink-400">Trini Predict · prototype v1 · 18+ only</span>
        </div>
      </div>
    </footer>
  );
}
