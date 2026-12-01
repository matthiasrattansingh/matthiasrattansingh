// Seed data for the Trini Predict prototype.
//
// Every market here is a play-money demo. Anything in `placeholders` is a fact
// that MUST be checked and filled in through Admin before real use — fixture
// dates, vendor names, station choice, benchmark sources and official dates.

import type { AppState, Market, MarketEvent, Position, PricePoint, Trade, User } from "@/types";
import { STARTING_BALANCE, round2 } from "@/lib/markets";

export const SEED_VERSION = 4;
/** The build date the seed was written against. Dates below are absolute and stated in plain words. */
export const SEED_NOW = "2026-12-01T09:00:00-04:00";

const CARNIVAL_MONDAY = "2027-02-08"; // Carnival 2027: Monday 8 & Tuesday 9 February (Ash Wednesday 10 Feb 2027)
const CARNIVAL_MONDAY_WORDS = "Monday 8 February 2027";

const WEATHER_STATION =
  "Piarco International Airport synoptic station (Trinidad and Tobago Meteorological Service), used as the official reading for Port of Spain";

type SeedMarket = Omit<Market, "outcomes" | "status" | "resolutionNote" | "slug"> & { slug?: string };

const base = {
  liquidityNote:
    "Prototype market maker: every 10 shares bought moves the price 1c. Play points only.",
};

const seedMarkets: SeedMarket[] = [
  /* ------------------------------ A. CPL ------------------------------ */
  {
    ...base,
    id: "tkr-next-match",
    question: "Will Trinbago Knight Riders win their next CPL match?",
    category: "CPL Cricket",
    description:
      "Trinbago Knight Riders' next scheduled Caribbean Premier League match after this market opens — the first fixture of the CPL 2027 season.",
    currentYesPrice: 58,
    volume: 2140,
    opensAt: "2026-11-02T08:00:00-04:00",
    closesAt: "2027-08-20T19:00:00-04:00",
    resolutionDate: "2027-08-21",
    resolutionSource: "Official CPL website (cplt20.com) match scorecard for that match.",
    resolutionCriteria:
      "Resolves Yes if Trinbago Knight Riders win their next scheduled CPL match played after this market opens, per the official CPL match result. Resolves No if they lose. A tie, no-result, or abandoned match also resolves No (a match decided by a Super Over counts as a win for the Super Over winner). If the match is postponed, the market stays open until the rescheduled match is completed. Trading closes at the scheduled start of the match.",
    imageEmoji: "🏏",
    featured: false,
    keyFacts: [
      { label: "Team", value: "Trinbago Knight Riders" },
      { label: "Match", value: "Next scheduled CPL match (CPL 2027 opener — fixture TBC)" },
      { label: "Tie / no-result / abandoned", value: "Resolves No" },
    ],
    placeholders: [
      "CPL 2027 fixture list not yet announced: set the opponent, date, venue and start time. Closing date (20 Aug 2027, 7:00 PM) is a placeholder.",
    ],
    adminNote: "Placeholder date — must be updated to the real fixture before any real use.",
  },
  {
    ...base,
    id: "tkr-playoffs",
    question: "Will Trinbago Knight Riders make the CPL playoffs this season?",
    category: "CPL Cricket",
    description: "Whether Trinbago Knight Riders qualify for the playoff stage of the CPL 2027 season.",
    currentYesPrice: 64,
    volume: 3310,
    opensAt: "2026-11-02T08:00:00-04:00",
    closesAt: "2027-09-10T19:00:00-04:00",
    resolutionDate: "2027-09-12",
    resolutionSource: "Official CPL standings and published playoff fixtures on the CPL website (cplt20.com).",
    resolutionCriteria:
      "Resolves Yes if Trinbago Knight Riders are named in the official CPL 2027 playoff fixtures (any playoff match, including an eliminator or qualifier). Resolves No if the league stage ends and they are not in the playoff fixtures, or if the season is cancelled.",
    imageEmoji: "🏆",
    featured: false,
    keyFacts: [
      { label: "Season", value: "CPL 2027" },
      { label: "Counts as 'making the playoffs'", value: "Named in any official playoff fixture" },
    ],
    placeholders: ["CPL 2027 dates TBC: closing date (10 Sep 2027) and resolution date are placeholders."],
    adminNote: "Placeholder date — must be updated before any real use.",
  },
  {
    ...base,
    id: "qpo-rain-off",
    question: "Will a CPL match at Queen's Park Oval be rained off this season?",
    category: "CPL Cricket",
    description: "Whether any official CPL 2027 match scheduled at Queen's Park Oval, Port of Spain, is abandoned due to rain.",
    currentYesPrice: 35,
    volume: 1580,
    opensAt: "2026-11-02T08:00:00-04:00",
    closesAt: "2027-09-25T19:00:00-04:00",
    resolutionDate: "2027-09-30",
    resolutionSource: "Official CPL scorecard (cplt20.com) for each match scheduled at Queen's Park Oval.",
    resolutionCriteria:
      "Resolves Yes if an official CPL 2027 match scheduled at Queen's Park Oval is abandoned due to rain with no result, as shown on the official CPL scorecard. A match shortened by rain that still produces a result does NOT count. Resolves No if every CPL 2027 match at Queen's Park Oval produces a result (or is moved/abandoned for a reason other than rain).",
    imageEmoji: "🌧️",
    featured: false,
    keyFacts: [
      { label: "Venue", value: "Queen's Park Oval, Port of Spain" },
      { label: "Counts", value: "Abandoned due to rain with no result" },
      { label: "Does not count", value: "Rain-shortened match that still has a result" },
    ],
    placeholders: ["CPL 2027 Queen's Park Oval fixtures TBC: closing date (25 Sep 2027) is a placeholder."],
    adminNote: "Placeholder date — must be updated before any real use.",
  },

  /* ---------------------------- B. Weather ---------------------------- */
  {
    ...base,
    id: "pos-rain-saturday",
    question: "Will it rain in Port of Spain on Saturday 5 December 2026?",
    category: "Weather",
    description: "This Saturday's rain question. Measurable rain only — a few drops that do not register do not count.",
    currentYesPrice: 66,
    volume: 960,
    opensAt: "2026-11-30T08:00:00-04:00",
    closesAt: "2026-12-04T23:59:00-04:00",
    resolutionDate: "2026-12-06",
    resolutionSource: `Trinidad and Tobago Meteorological Service (MET Office) daily observation — ${WEATHER_STATION}.`,
    resolutionCriteria:
      "Resolves Yes if 0.2 mm or more of rain is recorded for Saturday 5 December 2026 (00:00–23:59 local time) at the named station. Resolves No if less than 0.2 mm is recorded. Admin records the exact rainfall reading in the resolution note. Trading closes at 11:59 PM on Friday 4 December 2026, before the day starts.",
    imageEmoji: "☔",
    featured: false,
    keyFacts: [
      { label: "Place", value: "Port of Spain (reading taken at Piarco station)" },
      { label: "Day", value: "Saturday 5 December 2026" },
      { label: "Threshold", value: "0.2 mm or more of rain" },
    ],
    placeholders: ["Confirm the exact MET Office station/page used for Port of Spain rainfall."],
  },
  {
    ...base,
    id: "storm-watch-2027",
    question: "Will Trinidad be placed under a tropical storm watch or warning this hurricane season?",
    category: "Weather",
    description:
      "The 2026 Atlantic hurricane season ended on 30 November 2026, so 'this season' means the 2027 season (1 June – 30 November 2027).",
    currentYesPrice: 22,
    volume: 1220,
    opensAt: "2026-11-02T08:00:00-04:00",
    closesAt: "2027-11-30T23:59:00-04:00",
    resolutionDate: "2027-12-01",
    resolutionSource: "Trinidad and Tobago Meteorological Service official tropical storm watch / warning bulletins.",
    resolutionCriteria:
      "Resolves Yes if, between 1 June 2027 and 30 November 2027, the Trinidad and Tobago Meteorological Service issues an official Tropical Storm Watch or Tropical Storm Warning (or a Hurricane Watch/Warning) that includes Trinidad. A watch or warning for Tobago only does not count. Resolves No otherwise. If a qualifying bulletin is issued, trading closes immediately.",
    imageEmoji: "🌀",
    featured: false,
    keyFacts: [
      { label: "Season", value: "1 Jun – 30 Nov 2027" },
      { label: "Counts", value: "Official TS/Hurricane Watch or Warning covering Trinidad" },
      { label: "Does not count", value: "Tobago-only bulletins, advisories or 'yellow level' alerts" },
    ],
  },
  {
    ...base,
    id: "hotter-december",
    question: "Will December 2026 be hotter than average in Trinidad?",
    category: "Weather",
    description: "This month's average temperature compared with the long-term December average.",
    currentYesPrice: 57,
    volume: 1040,
    opensAt: "2026-12-01T00:00:00-04:00",
    closesAt: "2026-12-15T23:59:00-04:00",
    resolutionDate: "2027-01-15",
    resolutionSource:
      "Trinidad and Tobago Meteorological Service monthly climate summary for December 2026 — Piarco International Airport station.",
    resolutionCriteria:
      "Resolves Yes if the mean air temperature for December 2026 at Piarco, as stated in the MET Office monthly summary, is higher than the stated long-term (1991–2020) December mean of 26.5 °C. Resolves No if it is equal to or lower. Trading closes on 15 December 2026, mid-month.",
    imageEmoji: "🌡️",
    featured: false,
    keyFacts: [
      { label: "Period", value: "1–31 December 2026" },
      { label: "Station", value: "Piarco International Airport" },
      { label: "Long-term average (threshold)", value: "26.5 °C (1991–2020 December mean)" },
    ],
    placeholders: ["Confirm the long-term December mean temperature (26.5 °C is a placeholder) from the MET Office climate normals."],
  },

  /* ------------------------- D. Food & Prices ------------------------- */
  {
    ...base,
    id: "doubles-above-10",
    question: "Will the price of a doubles in Port of Spain be higher than TT$10.00 on Friday 8 January 2027?",
    category: "Food & Prices",
    description:
      "An observed street-price market: we check what three named Port of Spain doubles vendors actually charge on the check date and take the middle price.",
    currentYesPrice: 44,
    volume: 2750,
    opensAt: "2026-12-01T06:00:00-04:00",
    closesAt: "2027-01-07T23:59:00-04:00",
    resolutionDate: "2027-01-08",
    resolutionSource:
      "Direct price check at the 3 named vendors on the check date (in person or posted-price photo), recorded by Admin.",
    resolutionCriteria:
      "On Friday 8 January 2027, check the posted/charged price of one standard doubles (standard toppings, no extras) at each of the 3 named Port of Spain vendors. Take the median of the 3 prices. Resolves Yes if the median is higher than TT$10.00. Resolves No if the median is equal to or lower than TT$10.00. If a vendor is closed on the check date, check that vendor on its next open day and note it. A vendor that has stopped selling doubles may only be replaced if the replacement was noted in Admin before the check date. The resolution note records the check date, each vendor's observed price, who checked it, and how.",
    imageEmoji: "🥙",
    featured: true,
    keyFacts: [
      { label: "Benchmark", value: "TT$10.00 (placeholder — set from a launch-day check)" },
      { label: "Check date", value: "Friday 8 January 2027 (first Friday after 30 days, skipping New Year's Day)" },
      { label: "Method", value: "Median of 3 named vendors' prices" },
    ],
    priceCheck: {
      item: "one standard doubles (standard toppings, no extras)",
      benchmarkTT: 10.0,
      checkDate: "2027-01-08",
      vendors: [
        { label: "Vendor 1", name: "[Vendor 1 name]", location: "[Location description, Port of Spain]" },
        { label: "Vendor 2", name: "[Vendor 2 name]", location: "[Location description, Port of Spain]" },
        { label: "Vendor 3", name: "[Vendor 3 name]", location: "[Location description, Port of Spain]" },
      ],
    },
    placeholders: [
      "TT$10.00 is a benchmark placeholder: check the current median price at the 3 vendors at launch, set the benchmark from it and update the question text (keep TT$ and two decimals).",
      "Name Vendor 1, Vendor 2 and Vendor 3 with real vendor names and location descriptions. Do not use this market for real until they are named.",
    ],
    adminNote: "Do not publish for real use until the 3 vendors are named and the benchmark is checked.",
  },

  /* ---------------------------- E. Culture ---------------------------- */
  {
    ...base,
    id: "tt-world-cup-2030",
    question: "Will Trinidad & Tobago qualify for the next FIFA World Cup?",
    category: "Culture",
    description: "The next FIFA World Cup after the 2026 tournament is the 2030 FIFA World Cup.",
    currentYesPrice: 12,
    volume: 1890,
    opensAt: "2026-11-02T08:00:00-04:00",
    closesAt: "2029-11-30T23:59:00-04:00",
    resolutionDate: "2029-12-01",
    resolutionSource: "FIFA official list of qualified teams / Concacaf official qualification results.",
    resolutionCriteria:
      "Resolves Yes if Trinidad & Tobago's men's national team officially qualifies for the 2030 FIFA World Cup finals, including via an inter-confederation play-off. Resolves No once FIFA/Concacaf confirm T&T can no longer qualify. Trading closes when qualification or elimination is officially confirmed.",
    imageEmoji: "⚽",
    featured: false,
    keyFacts: [
      { label: "Tournament", value: "2030 FIFA World Cup (men's)" },
      { label: "Counts", value: "Official qualification, including via play-off" },
    ],
    placeholders: ["Closing date (30 Nov 2029) is a placeholder until the qualifying calendar is published."],
  },
  {
    ...base,
    id: "carnival-monday-rain",
    question: "Will it rain during Carnival Monday (8 February 2027) in Port of Spain?",
    category: "Culture",
    description: "Same method as the Saturday rain market, for Carnival Monday.",
    currentYesPrice: 31,
    volume: 1460,
    opensAt: "2026-11-02T08:00:00-04:00",
    closesAt: "2027-02-07T23:59:00-04:00",
    resolutionDate: "2027-02-09",
    resolutionSource: `Trinidad and Tobago Meteorological Service (MET Office) daily observation — ${WEATHER_STATION}.`,
    resolutionCriteria: `Resolves Yes if 0.2 mm or more of rain is recorded for Carnival Monday, ${CARNIVAL_MONDAY_WORDS} (00:00–23:59 local time), at the named station. Resolves No if less than 0.2 mm is recorded. Admin records the exact reading in the resolution note. Trading closes at 11:59 PM on Sunday 7 February 2027.`,
    imageEmoji: "🎭",
    featured: false,
    keyFacts: [
      { label: "Place", value: "Port of Spain (reading taken at Piarco station)" },
      { label: "Day", value: CARNIVAL_MONDAY_WORDS },
      { label: "Threshold", value: "0.2 mm or more of rain" },
    ],
    placeholders: [
      "Confirm Carnival Monday 2027 date (8 Feb 2027) against the official NCC calendar.",
      "Confirm the exact MET Office station/page used for Port of Spain rainfall.",
    ],
  },

  /* ---------------------------- F. Energy ----------------------------- */
  {
    ...base,
    id: "brent-december-2026",
    question: "Will Brent crude oil close higher at the end of December 2026 than it closed at the start of the month?",
    category: "Energy",
    description: "A month-long Brent crude comparison using one named settlement source.",
    currentYesPrice: 48,
    volume: 2010,
    opensAt: "2026-12-01T06:00:00-04:00",
    closesAt: "2026-12-30T23:59:00-04:00",
    resolutionDate: "2027-01-02",
    resolutionSource:
      "ICE Futures Europe Brent Crude front-month daily settlement price, as published by ICE (theice.com) — the named benchmark source for this market.",
    resolutionCriteria:
      "Compare the official ICE Brent Crude front-month settlement price on the first trading day of December 2026 (Tuesday 1 December 2026) with the settlement price on the last trading day of December 2026 (Thursday 31 December 2026). Resolves Yes if the end-of-month price is higher. Resolves No if it is equal to or lower. If the front-month contract rolls during the month, use the continuous front-month settlement as published. Admin records both prices and both dates in the resolution note.",
    imageEmoji: "🛢️",
    featured: false,
    keyFacts: [
      { label: "Benchmark", value: "ICE Brent Crude (front month) settlement" },
      { label: "Start date", value: "Tue 1 December 2026" },
      { label: "End date", value: "Thu 31 December 2026" },
      { label: "Ties", value: "Equal price resolves No" },
    ],
    placeholders: ["Confirm the named public source/page used to read the ICE Brent settlement before real use."],
  },
  {
    ...base,
    id: "natgas-carnival",
    question: "Will natural gas prices be higher by the end of Carnival 2027?",
    category: "Energy",
    description: "Henry Hub natural gas, from the start of December to Carnival Monday.",
    currentYesPrice: 52,
    volume: 1530,
    opensAt: "2026-12-01T06:00:00-04:00",
    closesAt: "2027-02-05T23:59:00-04:00",
    resolutionDate: "2027-02-09",
    resolutionSource:
      "NYMEX Henry Hub Natural Gas (front month) daily settlement price, as published by CME Group (cmegroup.com).",
    resolutionCriteria: `Uses one benchmark only: NYMEX Henry Hub Natural Gas front-month settlement. Compare the settlement on the start date, Tuesday 1 December 2026, with the settlement on the last trading day on or before Carnival Monday, ${CARNIVAL_MONDAY_WORDS} (that is Monday 8 February 2027 itself, if NYMEX trades that day). Resolves Yes if the end price is higher. Resolves No if it is equal to or lower. Admin records both prices and both dates in the resolution note.`,
    imageEmoji: "🔥",
    featured: false,
    keyFacts: [
      { label: "Benchmark", value: "NYMEX Henry Hub Natural Gas (front month)" },
      { label: "Start date", value: "Tue 1 December 2026" },
      { label: "End date", value: `Last trading day on or before ${CARNIVAL_MONDAY_WORDS}` },
      { label: "Ties", value: "Equal price resolves No" },
    ],
    placeholders: [
      "Confirm Carnival Monday 2027 date (8 Feb 2027) against the official NCC calendar.",
      "Confirm the named public source/page used to read the Henry Hub settlement.",
    ],
  },

  /* --------------------- G. Government & Public Life ------------------ */
  {
    ...base,
    id: "budget-before-carnival",
    question: "Will Parliament pass the national budget before Carnival 2027?",
    category: "Government & Public Life",
    description:
      "A process-and-timing market about when a public step happens. It is not about which party or person is right.",
    currentYesPrice: 71,
    volume: 1170,
    opensAt: "2026-11-02T08:00:00-04:00",
    closesAt: "2027-02-07T23:59:00-04:00",
    resolutionDate: "2027-02-08",
    resolutionSource:
      "Parliament of the Republic of Trinidad and Tobago — official Hansard / bill status record for the Appropriation Bill for the stated budget cycle (ttparliament.org).",
    resolutionCriteria: `Budget cycle: Fiscal Year 2026/2027 (1 October 2026 – 30 September 2027). Passing step that counts: the Appropriation Bill for that budget is passed by BOTH the House of Representatives and the Senate. Resolves Yes if that step is completed before 11:59 PM on Sunday 7 February 2027 (the day before Carnival Monday, ${CARNIVAL_MONDAY_WORDS}). Resolves No if it has not happened by then. Trading closes as soon as the official record shows the step completed.`,
    imageEmoji: "📜",
    featured: false,
    keyFacts: [
      { label: "Budget cycle", value: "FY 2026/2027" },
      { label: "Passing step", value: "Appropriation Bill passed in both Houses" },
      { label: "Deadline", value: "11:59 PM, Sunday 7 February 2027" },
      { label: "Carnival Monday", value: CARNIVAL_MONDAY_WORDS },
    ],
    placeholders: [
      "Confirm which budget cycle is still pending (if the FY2026/27 Appropriation Bill has already passed, retarget to the next cycle before use).",
      "Confirm Carnival Monday 2027 date (8 Feb 2027).",
    ],
  },
  {
    ...base,
    id: "election-called-2027",
    question: "Will a general election be called in Trinidad & Tobago in 2027?",
    category: "Government & Public Life",
    description:
      "Only about whether an election is officially called during the stated calendar year — not about who would win. Because this market opens in December 2026, 'this year' is set to calendar year 2027.",
    currentYesPrice: 7,
    volume: 640,
    opensAt: "2026-12-01T06:00:00-04:00",
    closesAt: "2027-12-31T23:59:00-04:00",
    resolutionDate: "2028-01-02",
    resolutionSource:
      "The Prime Minister's official announcement of the general election date, as published by the Office of the Prime Minister (opm.gov.tt).",
    resolutionCriteria:
      "Trigger that counts: the official announcement of a general election date by the Prime Minister. Resolves Yes if that announcement is made between 1 January 2027 and 11:59 PM on 31 December 2027. Resolves No if no such announcement has been made by 31 December 2027. Rumours, media speculation or by-elections do not count. Trading closes as soon as the official announcement is made.",
    imageEmoji: "🗳️",
    featured: false,
    keyFacts: [
      { label: "Year", value: "Calendar year 2027" },
      { label: "Trigger", value: "Official announcement of the general election date" },
      { label: "Not counted", value: "Rumours, speculation, local or by-elections" },
      { label: "Not asked", value: "Who wins — this market is only about timing" },
    ],
    placeholders: ["Confirm the trigger and primary source before real use (alternative: Presidential proclamation / EBC notice)."],
  },
];

/* --------------------------- C. Soca & Carnival --------------------------- */

export const seedEvents: MarketEvent[] = [
  {
    id: "road-march-2027",
    title: "Which Soca song will be the biggest song of the year?",
    category: "Soca & Carnival",
    description:
      "One Yes/No market per contender. For this event, 'biggest' means the official Road March winner for Carnival 2027.",
    resolutionCriteria: `Resolves to the song officially declared Road March winner for Carnival 2027 (Carnival Monday ${CARNIVAL_MONDAY_WORDS} and Tuesday 9 February 2027). That song's market resolves Yes; every other listed song resolves No. If the declared winner is not one of the listed songs, all listed songs resolve No.`,
    resolutionSource: "The official Road March 2027 result announced by the National Carnival Commission of Trinidad and Tobago (NCC).",
    resolutionDate: "2027-02-12",
    closesAt: `${CARNIVAL_MONDAY}T04:00:00-04:00`,
    imageEmoji: "🎶",
    note: "\"Biggest\" is defined only by the official Road March result for this market — not by opinion, streams, or social media debate.",
    placeholders: [
      "Song slots A–E are placeholders: fill in the season's real contenders (artist and title) in Admin once known. Do not invent titles.",
      "Confirm the official body/announcement that declares Road March 2027.",
    ],
  },
];

const songSlots = [
  { slot: "A", price: 30 },
  { slot: "B", price: 24 },
  { slot: "C", price: 19 },
  { slot: "D", price: 15 },
  { slot: "E", price: 12 },
];

for (const { slot, price } of songSlots) {
  const ev = seedEvents[0];
  const label = `Song ${slot} — [Artist] — [Title]`;
  seedMarkets.push({
    ...base,
    id: `road-march-song-${slot.toLowerCase()}`,
    question: `Will ${label} be declared Road March 2027?`,
    category: "Soca & Carnival",
    description: `Contender slot ${slot} in "${ev.title}". ${ev.note}`,
    currentYesPrice: price,
    volume: 400 + price * 30,
    opensAt: "2026-11-02T08:00:00-04:00",
    closesAt: ev.closesAt,
    resolutionDate: ev.resolutionDate,
    resolutionSource: ev.resolutionSource,
    resolutionCriteria: `Resolves Yes if this song is officially declared Road March winner for Carnival 2027. Resolves No if any other song is declared winner. ${ev.note}`,
    imageEmoji: "🎤",
    featured: false,
    eventId: ev.id,
    outcomeLabel: label,
    placeholders: [`Fill in the real artist and title for Song ${slot} in Admin.`],
  });
}

/* ------------------------------ Demo users ------------------------------ */

const demoUserSeeds: [string, string][] = [
  ["u-curepe", "CurepeCalculator"],
  ["u-socasage", "SocaSage"],
  ["u-oval", "OvalOracle"],
  ["u-maracas", "MaracasMaths"],
  ["u-brent", "BreezeAndBrent"],
  ["u-tobago", "TobagoTally"],
];

// [userId, marketId, side, shares, priceAtTrade (c), daysBeforeSeedNow]
type SeedTrade = [string, string, "yes" | "no", number, number, number];
const demoTradeSeeds: SeedTrade[] = [
  ["u-curepe", "doubles-above-10", "no", 120, 52, 0.1],
  ["u-curepe", "brent-december-2026", "yes", 80, 46, 0.05],
  ["u-curepe", "tkr-next-match", "yes", 60, 51, 21],
  ["u-curepe", "hotter-december", "yes", 50, 49, 0.3],
  ["u-curepe", "election-called-2027", "no", 150, 90, 0.04],
  ["u-curepe", "road-march-song-b", "yes", 40, 18, 14],
  ["u-socasage", "road-march-song-a", "yes", 150, 21, 25],
  ["u-socasage", "road-march-song-c", "yes", 60, 15, 18],
  ["u-socasage", "carnival-monday-rain", "no", 90, 64, 12],
  ["u-socasage", "doubles-above-10", "yes", 40, 47, 0.08],
  ["u-socasage", "tkr-playoffs", "yes", 70, 55, 20],
  ["u-oval", "tkr-next-match", "yes", 150, 49, 27],
  ["u-oval", "tkr-playoffs", "yes", 120, 52, 26],
  ["u-oval", "qpo-rain-off", "no", 100, 60, 22],
  ["u-oval", "tt-world-cup-2030", "no", 80, 85, 16],
  ["u-oval", "pos-rain-saturday", "yes", 30, 58, 1],
  ["u-maracas", "pos-rain-saturday", "yes", 110, 55, 1.5],
  ["u-maracas", "storm-watch-2027", "no", 140, 71, 23],
  ["u-maracas", "hotter-december", "no", 40, 52, 0.25],
  ["u-maracas", "budget-before-carnival", "yes", 100, 63, 19],
  ["u-maracas", "road-march-song-d", "yes", 50, 17, 9],
  ["u-maracas", "tkr-next-match", "no", 40, 47, 6],
  ["u-brent", "brent-december-2026", "no", 100, 50, 0.11],
  ["u-brent", "natgas-carnival", "yes", 160, 45, 0.09],
  ["u-brent", "budget-before-carnival", "no", 50, 33, 11],
  ["u-brent", "doubles-above-10", "yes", 90, 40, 0.12],
  ["u-brent", "qpo-rain-off", "yes", 70, 28, 17],
  ["u-brent", "election-called-2027", "yes", 40, 9, 0.07],
  ["u-tobago", "storm-watch-2027", "yes", 60, 26, 15],
  ["u-tobago", "tt-world-cup-2030", "yes", 100, 10, 24],
  ["u-tobago", "carnival-monday-rain", "yes", 80, 28, 8],
  ["u-tobago", "road-march-song-e", "yes", 70, 9, 13],
  ["u-tobago", "road-march-song-a", "yes", 40, 27, 4],
  ["u-tobago", "pos-rain-saturday", "no", 50, 40, 0.8],
  ["u-tobago", "natgas-carnival", "no", 60, 50, 0.06],
  ["u-tobago", "hotter-december", "yes", 30, 54, 0.2],
];

/* --------------------------- Price history --------------------------- */

function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function buildHistory(m: SeedMarket): PricePoint[] {
  const rand = mulberry32(hashString(m.id));
  const end = new Date(SEED_NOW).getTime();
  const start = Math.min(new Date(m.opensAt).getTime(), end - 6 * 3600_000);
  const n = 32;
  const step = (end - start) / (n - 1);
  const target = m.currentYesPrice;
  let p = Math.min(90, Math.max(5, target + (rand() - 0.5) * 24));
  const opening = p;
  const pts: PricePoint[] = [];
  for (let i = 0; i < n; i++) {
    const progress = i / (n - 1);
    const pull = opening + (target - opening) * progress;
    p = p + (pull - p) * 0.35 + (rand() - 0.5) * 4;
    p = Math.min(97, Math.max(3, p));
    pts.push({ t: new Date(start + step * i).toISOString(), p: Math.round(p * 10) / 10 });
  }
  pts[pts.length - 1].p = target;
  return pts;
}

/* ------------------------------ Assemble ------------------------------ */

export function buildSeedState(): AppState {
  const markets: Market[] = seedMarkets.map((m) => ({
    ...m,
    slug: m.slug ?? m.id,
    outcomes: ["Yes", "No"],
    status: "open",
    resolutionNote: null,
  }));

  const now = new Date(SEED_NOW).getTime();
  const users: User[] = demoUserSeeds.map(([id, displayName], i) => ({
    id,
    displayName,
    playBalance: STARTING_BALANCE,
    is18Confirmed: true,
    createdAt: new Date(now - (40 - i * 3) * 86400_000).toISOString(),
    isDemo: true,
    totalFunded: STARTING_BALANCE,
    lastResetDate: null,
  }));

  const trades: Trade[] = [];
  const positions: Position[] = [];
  demoTradeSeeds.forEach(([userId, marketId, side, shares, price, daysAgo], i) => {
    const totalCost = round2((shares * price) / 100);
    trades.push({
      id: `seed-t${i + 1}`,
      userId,
      marketId,
      side,
      action: "buy",
      shares,
      priceAtTrade: price,
      totalCost,
      createdAt: new Date(now - daysAgo * 86400_000).toISOString(),
    });
    const u = users.find((x) => x.id === userId)!;
    u.playBalance = round2(u.playBalance - totalCost);
    let pos = positions.find((p) => p.userId === userId && p.marketId === marketId);
    if (!pos) {
      pos = { userId, marketId, yesShares: 0, noShares: 0, averagePrice: { yes: 0, no: 0 } };
      positions.push(pos);
    }
    const key = side === "yes" ? "yesShares" : "noShares";
    const held = pos[key];
    pos.averagePrice[side] = round2((held * pos.averagePrice[side] + shares * price) / (held + shares));
    pos[key] = held + shares;
    const m = markets.find((x) => x.id === marketId)!;
    m.volume += shares;
  });
  trades.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const priceHistory: Record<string, PricePoint[]> = {};
  for (const m of seedMarkets) priceHistory[m.id] = buildHistory(m);

  return {
    version: SEED_VERSION,
    users,
    markets,
    events: seedEvents,
    trades,
    positions,
    payouts: [],
    priceHistory,
    currentUserId: null,
  };
}
