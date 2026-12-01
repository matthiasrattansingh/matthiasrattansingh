// Credits: earned for beating the crowd, not for trading more. Credits have no cash value.
// One call per resolved market on your net side, at your average entry price p (cents):
//   right -> +(100 - p)      wrong -> -p
// Copying a fair crowd price averages zero, so a positive score means you knew better.

export const SKILL_RULE =
  "When a market resolves, you earn 100 minus the price you paid in credits if you were right, or lose the price you paid if you were wrong. One call per market, however many shares — so credits reward being right against the crowd, not trading big. Credits have no cash value.";

export function skillIfRight(price: number) {
  return Math.round(100 - price);
}

export interface Tier {
  name: string;
  emoji: string;
  min: number;
}

export const TIERS: Tier[] = [
  { name: "Oracle", emoji: "🔮", min: 300 },
  { name: "Sharp", emoji: "🎯", min: 150 },
  { name: "Contender", emoji: "⚡", min: 50 },
  { name: "Rookie", emoji: "🌱", min: -Infinity },
];

export function tierFor(skill: number): Tier {
  return TIERS.find((t) => skill >= t.min)!;
}

export interface UserRecord {
  calls: number;
  correct: number;
  skill: number;
  season_calls: number;
  season_correct: number;
  season_skill: number;
  underdog_wins: number;
  daily_correct: number;
  best_score: number | null;
  best_question: string | null;
  best_entry: number | null;
  best_side: string | null;
}

export interface Badge {
  emoji: string;
  name: string;
  how: string;
  earned: boolean;
}

export function badgesFor(r: UserRecord | null): Badge[] {
  const calls = r?.calls ?? 0;
  const correct = r?.correct ?? 0;
  return [
    { emoji: "🎉", name: "First call", how: "Be right on a resolved market", earned: correct >= 1 },
    { emoji: "🦅", name: "Called it", how: "Be right after buying at 25c or less", earned: (r?.underdog_wins ?? 0) >= 1 },
    { emoji: "📅", name: "Daily regular", how: "Be right on 10 daily markets", earned: (r?.daily_correct ?? 0) >= 10 },
    { emoji: "🎯", name: "Sharp eye", how: "10+ correct calls with 60%+ accuracy", earned: correct >= 10 && correct / Math.max(1, calls) >= 0.6 },
    { emoji: "🔮", name: "Beat the crowd", how: "Reach 300 credits in total", earned: (r?.skill ?? 0) >= 300 },
  ];
}

export function seasonLabel(d: Date = new Date()) {
  return d.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "America/Port_of_Spain" });
}
