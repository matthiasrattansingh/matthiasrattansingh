"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Category, Market, PriceEvidence, Side } from "@/types";
import { useStore } from "@/lib/store";
import {
  CATEGORIES,
  fmtDate,
  fmtPoints,
  fmtTT,
  median,
  publishProblems,
  statusLabel,
  wordingProblems,
} from "@/lib/markets";
import { MIN_RESOLUTION_NOTE } from "@/lib/trades";
import { TEMPLATES, blankFieldProblems, draftToMarket, type MarketDraft } from "@/lib/templates";
import { Loading, StatusBadge } from "@/components/ui";
import JoinForm from "@/components/JoinForm";

export default function AdminPage() {
  const { state, ready, currentUser, isAdmin } = useStore();
  const [filter, setFilter] = useState<"all" | "open" | "closed" | "resolved">("all");
  if (!ready) return <Loading />;
  if (!currentUser) {
    return (
      <div className="mx-auto max-w-md card p-6">
        <h1 className="mb-1 text-2xl font-extrabold">Admin</h1>
        <p className="mb-4 text-sm text-ink-600">Sign in with an admin account to create, close and resolve markets.</p>
        <JoinForm initialMode="signin" />
      </div>
    );
  }
  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-md card p-6 text-sm">
        <h1 className="mb-1 text-2xl font-extrabold">Admin</h1>
        <p className="text-ink-600">
          Your account ({currentUser.displayName}) isn&apos;t an admin. Market creation and resolution are limited to admins so
          every result is checked against its named source.
        </p>
      </div>
    );
  }

  const markets = state.markets.filter((m) =>
    filter === "all" ? true : filter === "resolved" ? m.status.startsWith("resolved") : m.status === filter,
  );

  return (
    <div className="space-y-8">
      <div className="rounded-2xl border border-sea-500/30 bg-sea-50 p-4">
        <h1 className="text-2xl font-extrabold">Admin</h1>
        <p className="text-sm">
          Signed in as <strong>{currentUser.displayName}</strong> (admin). Changes here are live for everyone: resolving a market
          pays out every holder immediately and cannot be undone.
        </p>
      </div>

      <CreateMarket />

      <EventsAdmin />

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold">Manage markets</h2>
          <div className="flex gap-1 text-sm">
            {(["all", "open", "closed", "resolved"] as const).map((f) => (
              <button key={f} onClick={() => setFilter(f)} className={`rounded-lg px-3 py-1 ${filter === f ? "bg-sea-600 text-white" : "bg-white"}`}>
                {f[0].toUpperCase() + f.slice(1)}
              </button>
            ))}
          </div>
        </div>
        {markets.length === 0 && <p className="text-sm text-ink-600">No markets in this view.</p>}
        {markets.map((m) => (
          <MarketAdminRow key={m.id} market={m} />
        ))}
      </section>

    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Create                                                              */
/* ------------------------------------------------------------------ */

const emptyCustom: MarketDraft = {
  question: "",
  category: "Culture",
  description: "",
  resolutionCriteria: "",
  resolutionSource: "",
  resolutionDate: "",
  closesAt: "",
  imageEmoji: "❓",
  currentYesPrice: 50,
  keyFacts: [],
  priceCheck: null,
};

function CreateMarket() {
  const { createMarket } = useStore();
  const [templateId, setTemplateId] = useState<string>(TEMPLATES[0].id);
  const [values, setValues] = useState<Record<string, string>>({});
  const [custom, setCustom] = useState<MarketDraft>(emptyCustom);
  const [startPrice, setStartPrice] = useState("50");
  const [created, setCreated] = useState<Market | null>(null);
  const [busy, setBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const template = TEMPLATES.find((t) => t.id === templateId);
  const draft: MarketDraft = template ? { ...template.build(values), currentYesPrice: Number(startPrice) || 50 } : custom;

  const problems = useMemo(() => {
    const p: string[] = [];
    if (template) p.push(...blankFieldProblems(template, values), ...(template.extraProblems?.(values) ?? []));
    p.push(...publishProblems(draft));
    p.push(...wordingProblems(`${draft.question} ${draft.resolutionCriteria}`));
    const sp = template ? Number(startPrice) : draft.currentYesPrice;
    if (!(sp >= 1 && sp <= 99)) p.push("Starting Yes price must be between 1 and 99.");
    return Array.from(new Set(p));
  }, [template, values, draft, startPrice]);

  async function publish() {
    if (problems.length) return;
    setBusy(true);
    const r = await createMarket(draftToMarket(draft));
    setBusy(false);
    if (r.ok) {
      setCreated(r.value);
      setCreateError(null);
      setValues({});
      setCustom(emptyCustom);
    } else setCreateError(r.error);
  }

  return (
    <section className="card space-y-4 p-5">
      <div>
        <h2 className="text-xl font-bold">Create a market</h2>
        <p className="text-sm text-ink-600">
          A market cannot go live until the question, how it resolves, the resolution source and the resolution date are all
          filled in, with no blank template slots.
        </p>
      </div>
      <div>
        <label className="label" htmlFor="tpl">Start from</label>
        <select
          id="tpl"
          className="input"
          value={templateId}
          onChange={(e) => {
            setTemplateId(e.target.value);
            setValues({});
            setCreated(null);
          }}
        >
          {TEMPLATES.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
          <option value="custom">Custom market (write every field)</option>
        </select>
        {template && <p className="mt-1 text-xs text-ink-600">{template.blurb}</p>}
      </div>

      {template ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {template.fields.map((f) =>
            f.type === "checkbox" ? (
              <label key={f.key} className="flex items-start gap-2 text-sm sm:col-span-2">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 accent-sea-600"
                  checked={values[f.key] === "yes"}
                  onChange={(e) => setValues({ ...values, [f.key]: e.target.checked ? "yes" : "" })}
                />
                {f.label}
              </label>
            ) : (
              <div key={f.key}>
                <label className="label" htmlFor={`f-${f.key}`}>{f.label}</label>
                <input
                  id={`f-${f.key}`}
                  className="input"
                  type={f.type ?? "text"}
                  step={f.type === "number" ? "0.01" : undefined}
                  placeholder={f.placeholder}
                  value={values[f.key] ?? ""}
                  onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
                />
                {f.help && <p className="mt-0.5 text-xs text-ink-400">{f.help}</p>}
              </div>
            ),
          )}
          <div>
            <label className="label" htmlFor="sp">Starting Yes price (c)</label>
            <input id="sp" className="input" type="number" min={1} max={99} value={startPrice} onChange={(e) => setStartPrice(e.target.value)} />
          </div>
        </div>
      ) : (
        <CustomFields draft={custom} onChange={setCustom} />
      )}

      <div className="rounded-xl bg-black/[0.03] p-4 text-sm">
        <div className="label">Preview</div>
        <p className="font-semibold">{draft.question || "—"}</p>
        <p className="mt-2 text-ink-600">{draft.resolutionCriteria || "How it resolves: —"}</p>
        <p className="mt-2"><span className="text-ink-600">Source:</span> {draft.resolutionSource || "—"}</p>
        <p className="mt-1">
          <span className="text-ink-600">Closes:</span> {draft.closesAt ? fmtDate(draft.closesAt) : "—"} ·{" "}
          <span className="text-ink-600">Resolves:</span> {draft.resolutionDate ? fmtDate(draft.resolutionDate) : "—"}
        </p>
      </div>

      {problems.length > 0 && (
        <ul className="list-disc space-y-0.5 rounded-xl bg-sun-100 py-3 pr-3 pl-8 text-sm">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {createError && <p className="rounded-xl bg-no-50 px-3 py-2 text-sm text-no">{createError}</p>}
      <button className="btn-primary" disabled={problems.length > 0 || busy} onClick={publish}>
        {busy ? "Publishing…" : "Publish market"}
      </button>
      {created && (
        <p className="rounded-xl bg-yes-50 px-3 py-2 text-sm text-yes">
          Market is live: <Link href={`/market/${created.id}`} className="font-semibold underline">{created.question}</Link>
        </p>
      )}
    </section>
  );
}

function CustomFields({ draft, onChange }: { draft: MarketDraft; onChange: (d: MarketDraft) => void }) {
  const set = (patch: Partial<MarketDraft>) => onChange({ ...draft, ...patch });
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label className="label">Exact question</label>
        <input className="input" value={draft.question} onChange={(e) => set({ question: e.target.value })} />
      </div>
      <div>
        <label className="label">Category</label>
        <select className="input" value={draft.category} onChange={(e) => set({ category: e.target.value as Category })}>
          {CATEGORIES.map((c) => (
            <option key={c.name}>{c.name}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">Icon (emoji)</label>
        <input className="input" value={draft.imageEmoji} onChange={(e) => set({ imageEmoji: e.target.value })} />
      </div>
      <div className="sm:col-span-2">
        <label className="label">Description</label>
        <input className="input" value={draft.description} onChange={(e) => set({ description: e.target.value })} />
      </div>
      <div className="sm:col-span-2">
        <label className="label">How it will be resolved (criteria)</label>
        <textarea className="input min-h-24" value={draft.resolutionCriteria} onChange={(e) => set({ resolutionCriteria: e.target.value })} />
      </div>
      <div className="sm:col-span-2">
        <label className="label">Resolution source</label>
        <input className="input" value={draft.resolutionSource} onChange={(e) => set({ resolutionSource: e.target.value })} />
      </div>
      <div>
        <label className="label">Trading closes</label>
        <input className="input" type="date" value={draft.closesAt.slice(0, 10)} onChange={(e) => set({ closesAt: e.target.value ? `${e.target.value}T23:59:00-04:00` : "" })} />
      </div>
      <div>
        <label className="label">Resolution date</label>
        <input className="input" type="date" value={draft.resolutionDate} onChange={(e) => set({ resolutionDate: e.target.value })} />
      </div>
      <div>
        <label className="label">Starting Yes price (c)</label>
        <input className="input" type="number" min={1} max={99} value={draft.currentYesPrice} onChange={(e) => set({ currentYesPrice: Number(e.target.value) })} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Grouped events (Soca)                                               */
/* ------------------------------------------------------------------ */

function EventsAdmin() {
  const { state, resolveEvent } = useStore();
  const [winner, setWinner] = useState<Record<string, string>>({});
  const [note, setNote] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Record<string, string>>({});

  return (
    <section className="space-y-3">
      <h2 className="text-xl font-bold">Grouped events</h2>
      {state.events.map((ev) => {
        const ms = state.markets.filter((m) => m.eventId === ev.id);
        const unresolved = ms.filter((m) => !m.status.startsWith("resolved"));
        return (
          <div key={ev.id} className="card space-y-3 p-5 text-sm">
            <div>
              <Link href={`/event/${ev.id}`} className="font-semibold hover:text-sea-700">{ev.imageEmoji} {ev.title}</Link>
              <p className="text-ink-600">
                Edit each song slot&apos;s artist and title under &ldquo;Manage markets&rdquo; below (Edit → Song label). Do not invent titles.
              </p>
            </div>
            <ul className="list-disc pl-5">
              {ms.map((m) => (
                <li key={m.id}>{m.outcomeLabel} — {statusLabel(m.status)}</li>
              ))}
            </ul>
            {unresolved.length > 0 && (
              <div className="space-y-2 rounded-xl bg-black/[0.03] p-3">
                <div className="label">Resolve the whole event</div>
                <select className="input" value={winner[ev.id] ?? ""} onChange={(e) => setWinner({ ...winner, [ev.id]: e.target.value })}>
                  <option value="">Choose the officially declared winner…</option>
                  {unresolved.map((m) => (
                    <option key={m.id} value={m.id}>{m.outcomeLabel}</option>
                  ))}
                  <option value="__none">Winner is not one of the listed songs (all resolve No)</option>
                </select>
                <textarea
                  className="input min-h-20"
                  placeholder="Resolution note: the official announcement checked, when, and the declared winner."
                  value={note[ev.id] ?? ""}
                  onChange={(e) => setNote({ ...note, [ev.id]: e.target.value })}
                />
                <button
                  className="btn-primary"
                  disabled={!winner[ev.id] || (note[ev.id] ?? "").trim().length < MIN_RESOLUTION_NOTE}
                  onClick={async () => {
                    if (!window.confirm("Resolve every song in this event and pay out? This cannot be undone.")) return;
                    const r = await resolveEvent(ev.id, winner[ev.id] === "__none" ? null : winner[ev.id], note[ev.id] ?? "");
                    setMsg({ ...msg, [ev.id]: r.ok ? `Event resolved. Paid out ${fmtPoints(r.value.paid)} to winning holders.` : r.error });
                  }}
                >
                  Resolve event and pay out
                </button>
                <p className="text-xs text-ink-400">Note must be at least {MIN_RESOLUTION_NOTE} characters.</p>
              </div>
            )}
            {msg[ev.id] && <p className="text-sea-700">{msg[ev.id]}</p>}
          </div>
        );
      })}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Per-market admin: edit / close / resolve                            */
/* ------------------------------------------------------------------ */

function MarketAdminRow({ market }: { market: Market }) {
  const { closeMarket } = useStore();
  const [panel, setPanel] = useState<"none" | "edit" | "resolve">("none");
  const [msg, setMsg] = useState<string | null>(null);
  const resolved = market.status.startsWith("resolved");

  return (
    <div className="card p-4 text-sm">
      <div className="flex flex-wrap items-start gap-3">
        <span className="text-xl">{market.imageEmoji}</span>
        <div className="min-w-0 flex-1">
          <Link href={`/market/${market.id}`} className="font-semibold hover:text-sea-700">{market.question}</Link>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-600">
            <StatusBadge status={market.status} />
            <span>{market.category}</span>
            <span>· Yes {Math.round(market.currentYesPrice)}c</span>
            <span>· {market.volume.toLocaleString()} shares traded</span>
            <span>· resolves {fmtDate(market.resolutionDate)}</span>
            {market.placeholders && market.placeholders.length > 0 && (
              <span className="rounded-full bg-sun-100 px-2 py-0.5 font-semibold text-ink-900">{market.placeholders.length} placeholder(s)</span>
            )}
          </div>
          {market.adminNote && <p className="mt-1 text-xs text-no">{market.adminNote}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {!resolved && (
            <button className="btn-ghost" onClick={() => setPanel(panel === "edit" ? "none" : "edit")}>Edit</button>
          )}
          {market.status === "open" && (
            <button
              className="btn-ghost"
              onClick={async () => {
                const r = await closeMarket(market.id);
                setMsg(r.ok ? "Market closed. Trading is stopped until it is resolved." : r.error);
              }}
            >
              Close
            </button>
          )}
          {!resolved && !market.eventId && (
            <button className="btn-primary" onClick={() => setPanel(panel === "resolve" ? "none" : "resolve")}>Resolve</button>
          )}
          {!resolved && market.eventId && <span className="self-center text-xs text-ink-400">Resolve via its event above</span>}
        </div>
      </div>
      {msg && <p className="mt-2 text-sea-700">{msg}</p>}
      {panel === "edit" && <EditMarket market={market} onDone={(m) => { setMsg(m); setPanel("none"); }} />}
      {panel === "resolve" && <ResolveMarket market={market} onDone={(m) => { setMsg(m); setPanel("none"); }} />}
    </div>
  );
}

function EditMarket({ market, onDone }: { market: Market; onDone: (msg: string) => void }) {
  const { updateMarket } = useStore();
  const [f, setF] = useState({
    question: market.question,
    outcomeLabel: market.outcomeLabel ?? "",
    description: market.description,
    resolutionCriteria: market.resolutionCriteria,
    resolutionSource: market.resolutionSource,
    closesAt: market.closesAt.slice(0, 10),
    resolutionDate: market.resolutionDate.slice(0, 10),
    featured: market.featured,
  });
  const [pc, setPc] = useState(market.priceCheck ?? null);
  const [error, setError] = useState<string | null>(null);

  const hardProblems = publishProblems({ ...f, closesAt: f.closesAt }).filter((p) => !p.includes("blank template slot"));
  const softProblems = publishProblems({ ...f }).filter((p) => p.includes("blank template slot"));

  async function save() {
    if (hardProblems.length) {
      setError(hardProblems.join(" "));
      return;
    }
    const wp = wordingProblems(`${f.question} ${f.resolutionCriteria}`);
    if (wp.length) {
      setError(wp.join(" "));
      return;
    }
    const closesAt = f.closesAt === market.closesAt.slice(0, 10) ? market.closesAt : `${f.closesAt}T23:59:00-04:00`;
    const r = await updateMarket(market.id, {
      question: f.question,
      outcomeLabel: market.eventId ? f.outcomeLabel : market.outcomeLabel,
      description: f.description,
      resolutionCriteria: f.resolutionCriteria,
      resolutionSource: f.resolutionSource,
      closesAt,
      resolutionDate: f.resolutionDate,
      featured: f.featured,
      priceCheck: pc,
    });
    onDone(r.ok ? "Saved." : r.error);
  }

  return (
    <div className="mt-4 grid gap-3 border-t border-black/5 pt-4 sm:grid-cols-2">
      {market.eventId && (
        <div className="sm:col-span-2">
          <label className="label">Song label (Song X — Artist — Title)</label>
          <input
            className="input"
            value={f.outcomeLabel}
            onChange={(e) => {
              const label = e.target.value;
              setF({ ...f, outcomeLabel: label, question: f.outcomeLabel ? f.question.replace(f.outcomeLabel, label) : f.question });
            }}
          />
        </div>
      )}
      <div className="sm:col-span-2">
        <label className="label">Exact question</label>
        <input className="input" value={f.question} onChange={(e) => setF({ ...f, question: e.target.value })} />
      </div>
      <div className="sm:col-span-2">
        <label className="label">Description</label>
        <input className="input" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
      </div>
      <div className="sm:col-span-2">
        <label className="label">How it will be resolved</label>
        <textarea className="input min-h-28" value={f.resolutionCriteria} onChange={(e) => setF({ ...f, resolutionCriteria: e.target.value })} />
      </div>
      <div className="sm:col-span-2">
        <label className="label">Resolution source</label>
        <input className="input" value={f.resolutionSource} onChange={(e) => setF({ ...f, resolutionSource: e.target.value })} />
      </div>
      <div>
        <label className="label">Trading closes</label>
        <input className="input" type="date" value={f.closesAt} onChange={(e) => setF({ ...f, closesAt: e.target.value })} />
      </div>
      <div>
        <label className="label">Resolution date</label>
        <input className="input" type="date" value={f.resolutionDate} onChange={(e) => setF({ ...f, resolutionDate: e.target.value })} />
      </div>
      <label className="flex items-center gap-2">
        <input type="checkbox" className="h-4 w-4 accent-sea-600" checked={f.featured} onChange={(e) => setF({ ...f, featured: e.target.checked })} />
        Featured on home page
      </label>

      {pc && (
        <div className="space-y-3 rounded-xl bg-black/[0.03] p-3 sm:col-span-2">
          <div className="label">Observed-price setup</div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">TT$ benchmark</label>
              <input className="input" type="number" step="0.01" value={pc.benchmarkTT} onChange={(e) => setPc({ ...pc, benchmarkTT: Number(e.target.value) })} />
              <p className="mt-0.5 text-xs text-ink-400">Update the question text to match (keep TT$ and two decimals).</p>
            </div>
            <div>
              <label className="label">Exact check date</label>
              <input className="input" type="date" value={pc.checkDate} onChange={(e) => setPc({ ...pc, checkDate: e.target.value })} />
            </div>
          </div>
          {pc.vendors.map((v, i) => (
            <div key={v.label} className="grid gap-2 sm:grid-cols-2">
              <input
                className="input"
                placeholder={`${v.label} name`}
                value={v.name}
                onChange={(e) => setPc({ ...pc, vendors: pc.vendors.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })}
              />
              <input
                className="input"
                placeholder={`${v.label} location`}
                value={v.location}
                onChange={(e) => setPc({ ...pc, vendors: pc.vendors.map((x, j) => (j === i ? { ...x, location: e.target.value } : x)) })}
              />
            </div>
          ))}
        </div>
      )}

      {softProblems.length > 0 && (
        <p className="rounded-xl bg-sun-100 px-3 py-2 text-xs sm:col-span-2">Still has placeholders: {softProblems.join(" ")}</p>
      )}
      {error && <p className="rounded-xl bg-no-50 px-3 py-2 text-no sm:col-span-2">{error}</p>}
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <button className="btn-primary" onClick={save}>Save changes</button>
        {market.placeholders && market.placeholders.length > 0 && (
          <PlaceholderClear market={market} onDone={onDone} />
        )}
      </div>
    </div>
  );
}

function PlaceholderClear({ market, onDone }: { market: Market; onDone: (m: string) => void }) {
  const { updateMarket } = useStore();
  return (
    <button
      className="btn-ghost"
      onClick={async () => {
        if (window.confirm("Confirm every placeholder fact on this market has been checked and filled in?")) {
          const r = await updateMarket(market.id, { placeholders: [], adminNote: undefined });
          onDone(r.ok ? "Placeholders marked as checked." : r.error);
        }
      }}
    >
      Mark placeholders as checked
    </button>
  );
}

function ResolveMarket({ market, onDone }: { market: Market; onDone: (msg: string) => void }) {
  const { resolveMarket } = useStore();
  const pc = market.priceCheck;
  const [outcome, setOutcome] = useState<Side | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Observed-price evidence
  const [checkDate, setCheckDate] = useState(pc?.checkDate ?? "");
  const [prices, setPrices] = useState<string[]>(["", "", ""]);
  const [vendorNotes, setVendorNotes] = useState<string[]>(["", "", ""]);
  const [checkedBy, setCheckedBy] = useState("");
  const [method, setMethod] = useState("in person");
  const [photo, setPhoto] = useState<string | null>(null);

  // Energy two-price helper
  const [startPrice, setStartPrice] = useState("");
  const [endPrice, setEndPrice] = useState("");

  const med = pc ? median(prices.map((p) => (p === "" ? NaN : Number(p)))) : null;
  const allPrices = prices.every((p) => p !== "" && Number(p) > 0);
  const suggested: Side | null = pc && allPrices && med !== null ? (med > pc.benchmarkTT ? "yes" : "no") : null;

  const energy = market.category === "Energy" && !pc;
  const energySuggested: Side | null =
    energy && startPrice && endPrice ? (Number(endPrice) > Number(startPrice) ? "yes" : "no") : null;

  function fillNote() {
    if (pc) {
      const lines = pc.vendors.map((v, i) => `${v.label} (${v.name}, ${v.location}): ${fmtTT(Number(prices[i]))}${vendorNotes[i] ? ` — ${vendorNotes[i]}` : ""}`);
      setNote(
        `Checked on ${fmtDate(checkDate)} by ${checkedBy || "[name]"} (${method}).\n${lines.join("\n")}\nMedian: ${fmtTT(med)} vs benchmark ${fmtTT(pc.benchmarkTT)} → ${suggested === "yes" ? "higher, resolves YES" : "equal or lower, resolves NO"}.`,
      );
      if (suggested) setOutcome(suggested);
    } else if (energy) {
      setNote(
        `Source checked: ${market.resolutionSource}\nStart price: ${startPrice} · End price: ${endPrice} → ${energySuggested === "yes" ? "end price higher, resolves YES" : "end price equal or lower, resolves NO"}.\nDates checked: [start date], [end date].`,
      );
      if (energySuggested) setOutcome(energySuggested);
    }
  }

  function onPhoto(file: File | undefined) {
    if (!file) return;
    if (file.size > 1_500_000) {
      setError("Photo is too large for the prototype (max 1.5 MB). Use a smaller image.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setPhoto(String(reader.result));
    reader.readAsDataURL(file);
  }

  async function submit() {
    if (!outcome) return setError("Choose Yes or No.");
    if (pc) {
      if (pc.vendors.some((v) => /\[[^\]]*\]/.test(`${v.name} ${v.location}`)))
        return setError("Name all 3 vendors (Edit → Observed-price setup) before resolving — an unnamed vendor can't be checked.");
      if (!allPrices) return setError("Enter the observed TT$ price for all 3 vendors.");
      if (!checkedBy.trim()) return setError("Record who checked the prices.");
      if (!checkDate) return setError("Record the check date.");
    }
    if (/\[[^\]]*\]/.test(note)) return setError("The resolution note still has a blank [slot] — fill it in.");
    const evidence: PriceEvidence | null = pc
      ? {
          checkDate,
          observations: pc.vendors.map((v, i) => ({ vendorLabel: v.label, vendorName: v.name, priceTT: Number(prices[i]), note: vendorNotes[i] })),
          checkedBy,
          method,
          medianTT: med,
          photoDataUrl: photo,
        }
      : null;
    if (!window.confirm(`Resolve ${outcome.toUpperCase()} and pay out every winning holder? This cannot be undone.`)) return;
    const r = await resolveMarket(market.id, outcome, note, evidence);
    if (!r.ok) return setError(r.error);
    onDone(`Resolved ${outcome.toUpperCase()}. Paid ${fmtPoints(r.value.paid)} to winning holders.`);
  }

  return (
    <div className="mt-4 space-y-3 border-t border-black/5 pt-4">
      <div className="rounded-xl bg-black/[0.03] p-3 text-xs">
        <div><strong>Criteria:</strong> {market.resolutionCriteria}</div>
        <div className="mt-1"><strong>Source:</strong> {market.resolutionSource}</div>
      </div>

      {pc && (
        <div className="space-y-3 rounded-xl border border-black/10 p-3">
          <div className="label">Price evidence (required)</div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="label">Check date</label>
              <input className="input" type="date" value={checkDate} onChange={(e) => setCheckDate(e.target.value)} />
            </div>
            <div>
              <label className="label">Checked by</label>
              <input className="input" value={checkedBy} onChange={(e) => setCheckedBy(e.target.value)} placeholder="Name of checker" />
            </div>
            <div>
              <label className="label">How</label>
              <select className="input" value={method} onChange={(e) => setMethod(e.target.value)}>
                <option>in person</option>
                <option>posted price photo</option>
              </select>
            </div>
          </div>
          {pc.vendors.map((v, i) => (
            <div key={v.label} className="grid gap-2 sm:grid-cols-[1fr_120px_1fr] sm:items-center">
              <span>{v.label}: {v.name} <span className="text-ink-400">({v.location})</span></span>
              <input
                className="input"
                type="number"
                step="0.01"
                placeholder="TT$"
                value={prices[i]}
                onChange={(e) => setPrices(prices.map((p, j) => (j === i ? e.target.value : p)))}
              />
              <input
                className="input"
                placeholder="Note (e.g. closed, checked next open day)"
                value={vendorNotes[i]}
                onChange={(e) => setVendorNotes(vendorNotes.map((p, j) => (j === i ? e.target.value : p)))}
              />
            </div>
          ))}
          <div>
            <label className="label">Price evidence photo (optional)</label>
            <input type="file" accept="image/*" onChange={(e) => onPhoto(e.target.files?.[0])} className="text-sm" />
            {photo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt="Evidence preview" className="mt-2 max-h-32 rounded-lg border" />
            )}
          </div>
          <p>
            Median: <strong>{fmtTT(med)}</strong> vs benchmark <strong>{fmtTT(pc.benchmarkTT)}</strong>
            {suggested && <> → suggests <strong>{suggested.toUpperCase()}</strong></>}
          </p>
          <button className="btn-ghost" disabled={!allPrices} onClick={fillNote}>Fill resolution note from evidence</button>
        </div>
      )}

      {energy && (
        <div className="grid gap-3 rounded-xl border border-black/10 p-3 sm:grid-cols-3 sm:items-end">
          <div>
            <label className="label">Start-date settlement</label>
            <input className="input" type="number" step="0.001" value={startPrice} onChange={(e) => setStartPrice(e.target.value)} />
          </div>
          <div>
            <label className="label">End-date settlement</label>
            <input className="input" type="number" step="0.001" value={endPrice} onChange={(e) => setEndPrice(e.target.value)} />
          </div>
          <button className="btn-ghost" disabled={!startPrice || !endPrice} onClick={fillNote}>Fill note from prices</button>
        </div>
      )}

      <div className="flex gap-2">
        <button
          className={`btn flex-1 border ${outcome === "yes" ? "border-yes bg-yes text-white" : "border-black/10 bg-white"}`}
          onClick={() => setOutcome("yes")}
        >
          Resolve YES
        </button>
        <button
          className={`btn flex-1 border ${outcome === "no" ? "border-no bg-no text-white" : "border-black/10 bg-white"}`}
          onClick={() => setOutcome("no")}
        >
          Resolve NO
        </button>
      </div>
      <div>
        <label className="label">Resolution note (required) — what was checked, when, and what the result was</label>
        <textarea className="input min-h-28" value={note} onChange={(e) => setNote(e.target.value)} />
        <p className="mt-0.5 text-xs text-ink-400">{note.trim().length}/{MIN_RESOLUTION_NOTE} characters minimum</p>
      </div>
      {error && <p className="rounded-xl bg-no-50 px-3 py-2 text-no">{error}</p>}
      <button className="btn-primary" disabled={!outcome || note.trim().length < MIN_RESOLUTION_NOTE} onClick={submit}>
        Resolve {outcome ? outcome.toUpperCase() : ""} and pay out winners
      </button>
    </div>
  );
}
