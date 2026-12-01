import Link from "next/link";
import { MAX_SHARES_PER_MARKET, PRICE_RULE_SENTENCE, STARTING_BALANCE } from "@/lib/markets";
import { SKILL_RULE, TIERS } from "@/lib/skill";

export const metadata = { title: "How it works — Trini Predict" };

const steps = [
  {
    n: 1,
    title: "Pick a question",
    body: "Every market is a clear Yes/No question about Trinidad & Tobago — will it rain in Port of Spain on Saturday, will TKR make the playoffs, will a doubles cost more than the benchmark. Each one says exactly how and when it will be decided.",
  },
  {
    n: 2,
    title: "Buy Yes or No",
    body: "The price of a share is the crowd's chance. If Yes costs 64c, people think there's about a 64% chance. Buy Yes if you think the chance is higher, No if you think it's lower. You see the total cost and what you could get back before you confirm.",
  },
  {
    n: 3,
    title: "Get paid if you're right",
    body: "When the market resolves, each winning share pays out 100c (1 play point). Losing shares pay nothing. You can also sell your shares back at the current price any time before trading closes.",
  },
];

export default function HowItWorks() {
  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <h1 className="text-3xl font-extrabold">How it works</h1>
        <p className="mt-2 text-ink-600">Three steps. Play money only — you start with {STARTING_BALANCE.toLocaleString()} play points.</p>
      </div>
      <ol className="space-y-4">
        {steps.map((s) => (
          <li key={s.n} className="card flex gap-4 p-5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sea-600 text-lg font-bold text-white">{s.n}</span>
            <div>
              <h2 className="text-lg font-bold">{s.title}</h2>
              <p className="mt-1 text-ink-600">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>

      <section className="card space-y-3 p-5 text-sm">
        <h2 className="text-lg font-bold">A worked example</h2>
        <p>
          &ldquo;Will Trinbago Knight Riders win their next CPL match?&rdquo; shows <strong>64% chance — 64c</strong>. You buy 10 Yes
          shares for about 6.45 points. If TKR win, you get 10 points back (a 3.55-point profit). If they lose, tie, or the match
          is abandoned, those shares pay nothing.
        </p>
        <p>Yes price + No price always add up to 100c, so if Yes is 64c, No is 36c.</p>
      </section>

      <section className="card space-y-3 p-5 text-sm">
        <h2 className="text-lg font-bold">How prices move</h2>
        <p>{PRICE_RULE_SENTENCE}</p>
        <p className="text-ink-600">
          That keeps things easy to follow: a big order moves the price more than a small one, and you can always see the price
          after your order before you confirm.
        </p>
      </section>

      <section className="card space-y-3 p-5 text-sm">
        <h2 className="text-lg font-bold">Credits and seasons</h2>
        <p>{SKILL_RULE}</p>
        <p>
          Example: you buy YES at 20c and it happens — you earn <strong>+80 credits</strong>. You follow the crowd at 90c and it
          happens — <strong>+10</strong>. You buy at 90c and it doesn&apos;t happen — <strong>−90</strong>. Copying the crowd earns
          zero credits on average, so the only way up is to be right when others aren&apos;t.
        </p>
        <p>
          Every calendar month is a new season with a fresh leaderboard. Tiers:{" "}
          {TIERS.map((t) => `${t.emoji} ${t.name}${Number.isFinite(t.min) ? ` (${t.min}+)` : ""}`).join(" · ")}. Badges mark
          milestones like your first correct call or calling it at 25c or less. Credits are bragging rights only — no prizes and no cash value.
        </p>
      </section>

      <section className="card space-y-2 p-5 text-sm">
        <h2 className="text-lg font-bold">House rules</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>You can hold at most {MAX_SHARES_PER_MARKET} shares in any one market.</li>
          <li>If you run out of play points, you can reset to {STARTING_BALANCE.toLocaleString()} once per day.</li>
          <li>Every market shows the exact question, how it resolves, the resolution source and the resolution date.</li>
          <li>When a market resolves, the admin writes a resolution note: what was checked, when, and what the result was.</li>
        </ul>
        <p className="pt-2">
          More on limits and fairness: <Link href="/responsible" className="font-semibold text-sea-700 underline">Responsible play</Link>.
        </p>
      </section>
    </div>
  );
}
