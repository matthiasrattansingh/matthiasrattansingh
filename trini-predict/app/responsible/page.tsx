import Link from "next/link";
import { MAX_SHARES_PER_MARKET, RESET_THRESHOLD, STARTING_BALANCE } from "@/lib/markets";

export const metadata = { title: "Responsible play — Trini Predict" };

export default function Responsible() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold">Responsible play</h1>
        <p className="mt-2 text-ink-600">
          Trini Predict is a prototype for learning and fun. It exists to test whether people understand these questions, enjoy
          predicting them, and trust how they are resolved — without anyone risking real money.
        </p>
      </div>

      <Section title="Play money only">
        <p>
          Everything here uses play points. There are no deposits, no withdrawals, no payment providers, no crypto wallets and
          no prizes. Play points have no cash value and cannot be bought, sold or exchanged.
        </p>
      </Section>

      <Section title="Limits built in">
        <ul className="list-disc space-y-1 pl-5">
          <li>Every new player starts with {STARTING_BALANCE.toLocaleString()} play points.</li>
          <li>You can hold at most {MAX_SHARES_PER_MARKET} shares in any single market.</li>
          <li>
            If your balance falls below {RESET_THRESHOLD} points you can reset to {STARTING_BALANCE.toLocaleString()} — once per day.
            The point is practice, not chasing losses. If it stops being fun, take a break.
          </li>
          <li>You must confirm you are 18 or older to join.</li>
          <li>No countdown timers, no &ldquo;last chance&rdquo; pop-ups, and no nudges to trade more after a loss.</li>
          <li>
            Credits, seasons, tiers and badges reward accuracy, not volume: each market counts once however many shares you hold.
            Credits have no cash value and cannot be exchanged for money or prizes.
          </li>
        </ul>
      </Section>

      <Section title="What we will and won't make markets on">
        <p>
          v1 sticks to culture, sport, weather, music, public prices, energy benchmarks and the timing of public government
          processes. Government markets ask whether or when a public step happens — never which party or candidate will win.
        </p>
        <p>
          We do not run markets on death, violence, crime, personal harm, private individuals, or anything that could reward
          someone for causing an outcome.
        </p>
      </Section>

      <Section title="How resolution works">
        <ul className="list-disc space-y-1 pl-5">
          <li>Every market states the exact question, how it will be resolved, the resolution source and the resolution date before trading opens.</li>
          <li>When the result is known, the admin checks the named source and writes a resolution note: what was checked, when, and what the result was.</li>
          <li>Observed-price markets (like doubles) record each vendor&apos;s price, who checked it and how, and can include a photo.</li>
          <li>Each winning share then pays 100c (1 play point). Losing shares pay nothing.</li>
          <li>Government markets close as soon as the official announcement is made — not on rumour.</li>
        </ul>
      </Section>

      <Section title="Real money would be a different project">
        <p>
          A real-money prediction market in Trinidad &amp; Tobago would need proper legal advice and the right licence before
          launching — including confirming the position with the Gambling Control Commission — plus identity checks, deposit
          limits, self-exclusion tools and regulated payments handling. None of that exists here, and this codebase is not meant
          to be switched over to real money.
        </p>
      </Section>

      <p className="text-sm text-ink-600">
        New here? Start with <Link href="/how-it-works" className="font-semibold text-sea-700 underline">How it works</Link>.
      </p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card space-y-2 p-5 text-sm leading-relaxed">
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}
