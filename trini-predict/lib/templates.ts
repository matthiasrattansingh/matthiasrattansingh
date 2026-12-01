// Admin market templates. Each template turns a few named fields into a
// complete market with all four required plain-language fields filled in.
// A template cannot be published while any field is blank.

import type { Category, KeyFact, Market, PriceCheck } from "@/types";
import { fmtTT, slugify } from "@/lib/markets";

export interface TemplateField {
  key: string;
  label: string;
  type?: "text" | "date" | "number" | "time" | "checkbox";
  placeholder?: string;
  help?: string;
}

export interface MarketDraft {
  question: string;
  category: Category;
  description: string;
  resolutionCriteria: string;
  resolutionSource: string;
  resolutionDate: string;
  closesAt: string;
  imageEmoji: string;
  currentYesPrice: number;
  keyFacts: KeyFact[];
  priceCheck: PriceCheck | null;
}

export interface MarketTemplate {
  id: string;
  name: string;
  category: Category;
  blurb: string;
  fields: TemplateField[];
  build: (v: Record<string, string>) => MarketDraft;
  /** Extra checks beyond "no blank fields". */
  extraProblems?: (v: Record<string, string>) => string[];
}

export function longDate(iso: string): string {
  if (!iso) return "[date]";
  const d = new Date(`${iso.slice(0, 10)}T12:00:00`);
  return d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

export function addDays(iso: string, n: number): string {
  if (!iso) return "";
  const d = new Date(`${iso.slice(0, 10)}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString("en-CA");
}

const vendorFields: TemplateField[] = [1, 2, 3].flatMap((n) => [
  { key: `v${n}name`, label: `Vendor ${n} — name`, placeholder: "Real vendor name" },
  { key: `v${n}loc`, label: `Vendor ${n} — location`, placeholder: "Location description" },
]);

function vendorsFrom(v: Record<string, string>) {
  return [1, 2, 3].map((n) => ({ label: `Vendor ${n}`, name: v[`v${n}name`] ?? "", location: v[`v${n}loc`] ?? "" }));
}

const OBSERVED_PRICE_RULES = (item: string, date: string) =>
  `On ${longDate(date)}, check the posted/charged price of ${item} at each of the 3 named vendors and take the median of the 3 prices. If a vendor is closed on the check date, check it on its next open day and note it. A vendor that has stopped selling the item may only be replaced if the replacement was noted in Admin before the check date. The resolution note records the check date, each vendor's observed price, who checked it, and how (in person / posted price photo).`;

export const TEMPLATES: MarketTemplate[] = [
  {
    id: "cpl-match",
    name: "CPL match: Will [Team A] beat [Team B] on [date]?",
    category: "CPL Cricket",
    blurb: "Create a match market in under a minute once fixtures are announced.",
    fields: [
      { key: "teamA", label: "Team A", placeholder: "Trinbago Knight Riders" },
      { key: "teamB", label: "Team B", placeholder: "Opponent" },
      { key: "date", label: "Match date", type: "date" },
      { key: "time", label: "Scheduled start (local time)", type: "time" },
      { key: "venue", label: "Venue", placeholder: "Queen's Park Oval, Port of Spain" },
    ],
    build: (v) => ({
      question: `Will ${v.teamA || "[Team A]"} beat ${v.teamB || "[Team B]"} on ${v.date ? longDate(v.date) : "[date]"}?`,
      category: "CPL Cricket",
      description: `CPL match: ${v.teamA} vs ${v.teamB} at ${v.venue}.`,
      resolutionCriteria: `Resolves Yes if ${v.teamA} win the CPL match against ${v.teamB} scheduled for ${longDate(v.date)} at ${v.venue}, per the official CPL match result. Resolves No if ${v.teamB} win. A tie, no-result, or abandoned match resolves No (a match decided by a Super Over counts as a win for the Super Over winner). If the match is postponed, the market stays open until the rescheduled match is completed. Trading closes at the scheduled start.`,
      resolutionSource: "Official CPL website (cplt20.com) match scorecard for that match.",
      resolutionDate: addDays(v.date, 1),
      closesAt: v.date && v.time ? `${v.date}T${v.time}:00-04:00` : "",
      imageEmoji: "🏏",
      currentYesPrice: 50,
      keyFacts: [
        { label: "Match", value: `${v.teamA} vs ${v.teamB}` },
        { label: "Venue", value: v.venue },
        { label: "Date & start", value: `${longDate(v.date)}, ${v.time}` },
        { label: "Tie / no-result / abandoned", value: "Resolves No" },
      ],
      priceCheck: null,
    }),
  },
  {
    id: "soca-award",
    name: "Soca: Will a T&T Soca artist headline / win [named award or event] this year?",
    category: "Soca & Carnival",
    blurb: "Only publish with a named award/event, date and official source.",
    fields: [
      { key: "verb", label: "Headline or win?", placeholder: "win" , help: "Type 'win' or 'headline'." },
      { key: "award", label: "Named award or event", placeholder: "e.g. [Award name] 2027" },
      { key: "date", label: "Date of the award/event", type: "date" },
      { key: "source", label: "Official source", placeholder: "Organiser's official announcement / results page" },
    ],
    extraProblems: (v) => (v.verb && !/^(win|headline)$/i.test(v.verb.trim()) ? ["'Headline or win?' must be 'win' or 'headline'."] : []),
    build: (v) => {
      const verb = (v.verb || "win").trim().toLowerCase();
      return {
        question: `Will a Soca artist from Trinidad & Tobago ${verb} ${v.award || "[named award or event]"}?`,
        category: "Soca & Carnival",
        description: `Named ${verb === "win" ? "award" : "event"}: ${v.award} on ${longDate(v.date)}.`,
        resolutionCriteria:
          verb === "win"
            ? `Resolves Yes if the official winner of ${v.award} (announced on or around ${longDate(v.date)}) is a Soca artist who is a national of Trinidad & Tobago. Resolves No if the winner is anyone else or the award is not given.`
            : `Resolves Yes if a Soca artist who is a national of Trinidad & Tobago is billed as a headliner of ${v.award} on ${longDate(v.date)} in the official line-up. Resolves No otherwise or if the event is cancelled.`,
        resolutionSource: v.source,
        resolutionDate: addDays(v.date, 2),
        closesAt: v.date ? `${v.date}T00:00:00-04:00` : "",
        imageEmoji: "🎤",
        currentYesPrice: 50,
        keyFacts: [
          { label: "Award / event", value: v.award },
          { label: "Date", value: longDate(v.date) },
        ],
        priceCheck: null,
      };
    },
  },
  {
    id: "doubles-increase",
    name: "Doubles: Will the price of a doubles in Port of Spain increase at all by [date]?",
    category: "Food & Prices",
    blurb: "Same 3-vendor median method; compares the check-date median to the launch-date median.",
    fields: [
      { key: "checkDate", label: "Check date", type: "date" },
      { key: "launchDate", label: "Launch check date", type: "date" },
      { key: "launchMedian", label: "Launch-date median (TT$)", type: "number", placeholder: "e.g. 10.00" },
      ...vendorFields,
    ],
    extraProblems: (v) => (v.launchMedian && !(Number(v.launchMedian) > 0) ? ["Launch-date median must be a positive TT$ amount."] : []),
    build: (v) => {
      const launch = Number(v.launchMedian);
      return {
        question: `Will the price of a doubles in Port of Spain increase at all by ${v.checkDate ? longDate(v.checkDate) : "[date]"}?`,
        category: "Food & Prices",
        description: `Launch-date median recorded on ${longDate(v.launchDate)}: ${fmtTT(launch)}.`,
        resolutionCriteria: `${OBSERVED_PRICE_RULES("one standard doubles (standard toppings, no extras)", v.checkDate)} Resolves Yes if the check-date median is higher than the launch-date median of ${fmtTT(launch)} recorded on ${longDate(v.launchDate)}. Resolves No if it is equal or lower.`,
        resolutionSource: "Direct price check at the 3 named vendors on the check date, recorded by Admin.",
        resolutionDate: v.checkDate,
        closesAt: v.checkDate ? `${addDays(v.checkDate, -1)}T23:59:00-04:00` : "",
        imageEmoji: "🥙",
        currentYesPrice: 40,
        keyFacts: [
          { label: "Launch-date median", value: fmtTT(launch) },
          { label: "Check date", value: longDate(v.checkDate) },
          { label: "Method", value: "Median of 3 named vendors" },
        ],
        priceCheck: {
          item: "one standard doubles (standard toppings, no extras)",
          benchmarkTT: launch,
          checkDate: v.checkDate,
          vendors: vendorsFrom(v),
          launchMedianTT: launch,
          launchDate: v.launchDate,
        },
      };
    },
  },
  {
    id: "everyday-price",
    name: "Everyday prices: Will [named item] at [named place] cost more than TT$[benchmark] on [check date]?",
    category: "Food & Prices",
    blurb: "Observed-price method with 3 named vendors and a TT$ benchmark.",
    fields: [
      { key: "item", label: "Named item", placeholder: "e.g. a standard bake and shark" },
      { key: "place", label: "Named place", placeholder: "e.g. Maracas Bay" },
      { key: "benchmark", label: "Benchmark (TT$)", type: "number", placeholder: "e.g. 45.00" },
      { key: "checkDate", label: "Check date", type: "date" },
      ...vendorFields,
    ],
    extraProblems: (v) => (v.benchmark && !(Number(v.benchmark) > 0) ? ["Benchmark must be a positive TT$ amount."] : []),
    build: (v) => {
      const b = Number(v.benchmark);
      return {
        question: `Will ${v.item || "[named item]"} at ${v.place || "[named place]"} cost more than ${v.benchmark ? fmtTT(b) : "TT$[benchmark]"} on ${v.checkDate ? longDate(v.checkDate) : "[check date]"}?`,
        category: "Food & Prices",
        description: `Observed-price market for ${v.item} at ${v.place}.`,
        resolutionCriteria: `${OBSERVED_PRICE_RULES(v.item, v.checkDate)} Resolves Yes if the median is higher than ${fmtTT(b)}. Resolves No if it is equal or lower.`,
        resolutionSource: "Direct price check at the 3 named vendors on the check date, recorded by Admin.",
        resolutionDate: v.checkDate,
        closesAt: v.checkDate ? `${addDays(v.checkDate, -1)}T23:59:00-04:00` : "",
        imageEmoji: "🧾",
        currentYesPrice: 50,
        keyFacts: [
          { label: "Benchmark", value: fmtTT(b) },
          { label: "Check date", value: longDate(v.checkDate) },
          { label: "Method", value: "Median of 3 named vendors" },
        ],
        priceCheck: { item: v.item, benchmarkTT: b, checkDate: v.checkDate, vendors: vendorsFrom(v) },
      };
    },
  },
  {
    id: "energy-benchmark",
    name: "Energy: Will [named energy benchmark] close higher on [end date] than on [start date]?",
    category: "Energy",
    blurb: "Monthly energy market in under a minute — same two-price method as the Brent and gas markets.",
    fields: [
      { key: "benchmark", label: "Named benchmark", placeholder: "e.g. ICE Brent Crude (front month)" },
      { key: "startDate", label: "Start date (trading day)", type: "date" },
      { key: "endDate", label: "End date (trading day)", type: "date" },
      { key: "source", label: "Named settlement source", placeholder: "e.g. ICE official settlement, theice.com" },
    ],
    extraProblems: (v) => (v.startDate && v.endDate && v.endDate <= v.startDate ? ["End date must be after start date."] : []),
    build: (v) => ({
      question: `Will ${v.benchmark || "[named energy benchmark]"} close higher on ${v.endDate ? longDate(v.endDate) : "[end date]"} than on ${v.startDate ? longDate(v.startDate) : "[start date]"}?`,
      category: "Energy",
      description: `Two-price comparison for ${v.benchmark}.`,
      resolutionCriteria: `Compare the official ${v.benchmark} settlement / closing price on ${longDate(v.startDate)} with the settlement / closing price on ${longDate(v.endDate)}. If either date is not a trading day, use the last trading day before it. Resolves Yes if the end price is higher. Resolves No if it is equal or lower. Admin records both prices and both dates in the resolution note.`,
      resolutionSource: v.source,
      resolutionDate: addDays(v.endDate, 2),
      closesAt: v.endDate ? `${addDays(v.endDate, -1)}T23:59:00-04:00` : "",
      imageEmoji: "🛢️",
      currentYesPrice: 50,
      keyFacts: [
        { label: "Benchmark", value: v.benchmark },
        { label: "Start date", value: longDate(v.startDate) },
        { label: "End date", value: longDate(v.endDate) },
        { label: "Ties", value: "Equal price resolves No" },
      ],
      priceCheck: null,
    }),
  },
  {
    id: "lng-shipment",
    name: "Energy (template only): Will an LNG shipment from [named terminal] leave by [date]?",
    category: "Energy",
    blurb: "Admin template only. If no public source can confirm the departure, do not run this market.",
    fields: [
      { key: "terminal", label: "Named terminal", placeholder: "Terminal name and location" },
      { key: "date", label: "Leave-by date", type: "date" },
      { key: "source", label: "Public, checkable source for the departure", placeholder: "Named public source" },
      { key: "confirmPublic", label: "I confirm this source is public and can actually confirm the shipment departure", type: "checkbox" },
    ],
    extraProblems: (v) => (v.confirmPublic !== "yes" ? ["Confirm the departure source is public and checkable — an uncheckable market must not go live."] : []),
    build: (v) => ({
      question: `Will an LNG shipment from ${v.terminal || "[named terminal]"} leave by ${v.date ? longDate(v.date) : "[date]"}?`,
      category: "Energy",
      description: `LNG cargo departure from ${v.terminal}.`,
      resolutionCriteria: `Resolves Yes if the named public source confirms that an LNG cargo departed ${v.terminal} on or before 11:59 PM on ${longDate(v.date)}. Resolves No if the source shows no departure by then. If the source cannot confirm either way, the market resolves No and the resolution note says so.`,
      resolutionSource: v.source,
      resolutionDate: addDays(v.date, 3),
      closesAt: v.date ? `${addDays(v.date, -1)}T23:59:00-04:00` : "",
      imageEmoji: "🚢",
      currentYesPrice: 50,
      keyFacts: [
        { label: "Terminal", value: v.terminal },
        { label: "Leave by", value: longDate(v.date) },
      ],
      priceCheck: null,
    }),
  },
];

export function blankFieldProblems(t: MarketTemplate, v: Record<string, string>): string[] {
  return t.fields
    .filter((f) => f.type !== "checkbox" && !(v[f.key] ?? "").trim())
    .map((f) => `${f.label} is required.`);
}

export function draftToMarket(d: MarketDraft, extra?: Partial<Market>): Market {
  const id = slugify(d.question) || `market-${Date.now()}`;
  return {
    id,
    slug: id,
    question: d.question,
    category: d.category,
    description: d.description,
    outcomes: ["Yes", "No"],
    currentYesPrice: Math.min(99, Math.max(1, d.currentYesPrice)),
    volume: 0,
    liquidityNote: "Prototype market maker: every 10 shares bought moves the price 1c. Play points only.",
    opensAt: new Date().toISOString(),
    closesAt: d.closesAt,
    resolutionDate: d.resolutionDate,
    resolutionSource: d.resolutionSource,
    resolutionCriteria: d.resolutionCriteria,
    status: "open",
    resolutionNote: null,
    imageEmoji: d.imageEmoji,
    featured: false,
    keyFacts: d.keyFacts,
    priceCheck: d.priceCheck,
    ...extra,
  };
}
