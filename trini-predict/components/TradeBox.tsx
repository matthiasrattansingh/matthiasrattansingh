"use client";

import { useEffect, useState } from "react";
import type { Market, Side } from "@/types";
import { useStore } from "@/lib/store";
import { checkTrade, getPosition } from "@/lib/trades";
import { MAX_SHARES_PER_MARKET, isTradable, fmtChance, fmtPoints, fmtPrice, quote, round2, sidePrice } from "@/lib/markets";
import JoinForm from "@/components/JoinForm";
import ResetPanel from "@/components/ResetPanel";
import { skillIfRight } from "@/lib/skill";

type Mode = { action: "buy" | "sell"; side: Side };

export default function TradeBox({ market, initialMode }: { market: Market; initialMode?: Mode }) {
  const { state, currentUser, trade } = useStore();
  const [mode, setMode] = useState<Mode>(initialMode ?? { action: "buy", side: "yes" });
  const [sharesText, setSharesText] = useState("10");
  const [reviewing, setReviewing] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const initAction = initialMode?.action;
  const initSide = initialMode?.side;
  useEffect(() => {
    if (initAction && initSide) setMode({ action: initAction, side: initSide });
  }, [initAction, initSide]);

  if (!isTradable(market)) {
    return (
      <div className="card p-5 text-sm">
        <h2 className="text-base font-bold">Trading is closed</h2>
        <p className="mt-1 text-ink-600">
          {market.status === "closed" || market.status === "open"
            ? "This market has closed and is waiting for the official result. Positions will pay out when it resolves."
            : `This market resolved ${market.status === "resolved-yes" ? "YES" : "NO"}. Each winning share paid 100c (1 point).`}
        </p>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="card p-5">
        <h2 className="mb-3 text-base font-bold">Join or sign in to make a prediction</h2>
        <JoinForm />
      </div>
    );
  }

  const pos = getPosition(state, currentUser.id, market.id);
  const held = pos.yesShares + pos.noShares;
  const shares = Number(sharesText);
  const validShares = Number.isInteger(shares) && shares > 0;
  const q = validShares ? quote(market, mode.side, mode.action, shares) : null;
  const problem = validShares
    ? checkTrade(state, { userId: currentUser.id, marketId: market.id, side: mode.side, action: mode.action, shares })
    : "Enter a whole number of shares (1 or more).";
  const sideHeld = mode.side === "yes" ? pos.yesShares : pos.noShares;

  function pick(m: Mode) {
    setMode(m);
    setReviewing(false);
    setDone(null);
    setError(null);
  }

  async function confirm() {
    setBusy(true);
    const r = await trade({ marketId: market.id, side: mode.side, action: mode.action, shares });
    setBusy(false);
    setReviewing(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setError(null);
    setDone(
      `${mode.action === "buy" ? "Bought" : "Sold"} ${shares} ${mode.side.toUpperCase()} share${shares > 1 ? "s" : ""}. Your new balance is ${fmtPoints(r.value.newBalance)}.`,
    );
  }

  const tab = (m: Mode, label: string, disabled = false) => {
    const active = m.action === mode.action && m.side === mode.side;
    const color = m.side === "yes" ? "data-[on=true]:bg-yes data-[on=true]:text-white" : "data-[on=true]:bg-no data-[on=true]:text-white";
    return (
      <button
        type="button"
        data-on={active}
        disabled={disabled}
        onClick={() => pick(m)}
        className={`rounded-xl border border-black/10 px-2 py-2 text-sm font-semibold disabled:opacity-40 ${color}`}
      >
        {label}
      </button>
    );
  };

  return (
    <div className="card p-5">
      <h2 className="text-base font-bold">Make a prediction</h2>
      <p className="mt-0.5 text-xs text-ink-600">Balance {fmtPoints(currentUser.playBalance)}</p>

      <div className="mt-3 grid grid-cols-2 gap-2">
        {tab({ action: "buy", side: "yes" }, `Buy Yes · ${fmtPrice(sidePrice(market, "yes"))}`)}
        {tab({ action: "buy", side: "no" }, `Buy No · ${fmtPrice(sidePrice(market, "no"))}`)}
        {tab({ action: "sell", side: "yes" }, `Sell Yes (${pos.yesShares})`, pos.yesShares === 0)}
        {tab({ action: "sell", side: "no" }, `Sell No (${pos.noShares})`, pos.noShares === 0)}
      </div>

      <div className="mt-4">
        <label htmlFor="shares" className="label">Number of shares</label>
        <div className="flex gap-2">
          <input
            id="shares"
            inputMode="numeric"
            className="input text-lg font-semibold"
            value={sharesText}
            onChange={(e) => {
              setSharesText(e.target.value.replace(/[^0-9]/g, ""));
              setReviewing(false);
              setDone(null);
              setError(null);
            }}
          />
          {mode.action === "sell" && sideHeld > 0 && (
            <button type="button" className="btn-ghost" onClick={() => setSharesText(String(sideHeld))}>
              All
            </button>
          )}
        </div>
        <p className="mt-1 text-xs text-ink-400">
          You hold {held} of a maximum {MAX_SHARES_PER_MARKET} shares in this market.
        </p>
      </div>

      {q && (
        <dl className="mt-4 space-y-1.5 rounded-xl bg-black/[0.03] p-3 text-sm">
          <Row label={`Price now (${mode.side.toUpperCase()})`} value={fmtChance(q.startPrice)} />
          <Row label="Average price for this order" value={fmtPrice(q.avgPrice)} />
          {mode.action === "buy" ? (
            <>
              <Row label="Total cost" value={fmtPoints(q.total)} strong />
              <Row label={`Payout if ${mode.side.toUpperCase()} is right`} value={fmtPoints(shares)} />
              <Row label="Potential profit" value={fmtPoints(round2(shares - q.total))} />
              <Row label="Balance after" value={fmtPoints(round2(currentUser.playBalance - q.total))} />
            </>
          ) : (
            <>
              <Row label="You receive" value={fmtPoints(q.total)} strong />
              <Row label="Balance after" value={fmtPoints(round2(currentUser.playBalance + q.total))} />
            </>
          )}
          <Row label={`${mode.side.toUpperCase()} price after`} value={fmtPrice(q.endPrice)} />
          {mode.action === "buy" && (
            <Row
              label="Credits if you're right / wrong"
              value={`+${skillIfRight(q.avgPrice)} / −${Math.round(q.avgPrice)}`}
            />
          )}
        </dl>
      )}

      {problem && validShares && !done && <p className="mt-3 rounded-lg bg-no-50 px-3 py-2 text-sm text-no" role="alert">{problem}</p>}
      {error && <p className="mt-3 rounded-lg bg-no-50 px-3 py-2 text-sm text-no" role="alert">{error}</p>}
      {done && <p className="mt-3 rounded-lg bg-yes-50 px-3 py-2 text-sm text-yes" role="status">{done}</p>}

      {!reviewing ? (
        <button type="button" className="btn-primary mt-4 w-full" disabled={!!problem} onClick={() => setReviewing(true)}>
          Review {mode.action === "buy" ? "prediction" : "sale"}
        </button>
      ) : (
        <div className="mt-4 rounded-xl border border-sea-500/30 bg-sea-50 p-3 text-sm">
          <p>
            {mode.action === "buy" ? "Buy" : "Sell"} <strong>{shares} {mode.side.toUpperCase()}</strong> share{shares > 1 ? "s" : ""}{" "}
            for <strong>{fmtPoints(q!.total)}</strong>?
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" className="btn-ghost" onClick={() => setReviewing(false)}>
              Cancel
            </button>
            <button type="button" className="btn-primary" onClick={confirm} disabled={busy}>
              {busy ? "Saving…" : "Confirm"}
            </button>
          </div>
        </div>
      )}

      <div className="mt-4">
        <ResetPanel />
      </div>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-ink-600">{label}</dt>
      <dd className={strong ? "font-bold" : "font-medium"}>{value}</dd>
    </div>
  );
}
