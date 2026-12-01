"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import { canReset } from "@/lib/trades";
import { RESET_THRESHOLD, STARTING_BALANCE } from "@/lib/markets";

/** Shown only when a user has run out. Calm wording — no loss-chasing prompts. */
export default function ResetPanel() {
  const { currentUser, dailyReset } = useStore();
  const [msg, setMsg] = useState<string | null>(null);
  if (!currentUser || currentUser.playBalance >= RESET_THRESHOLD) return msg ? <p className="text-sm text-sea-700">{msg}</p> : null;
  const check = canReset(currentUser);
  return (
    <div className="rounded-xl border border-black/5 bg-sea-50 p-4 text-sm">
      <p className="font-semibold">You&apos;re out of play points.</p>
      <p className="mt-1 text-ink-600">
        Trini Predict is for learning and fun — not for chasing losses. Take a look at how your markets resolve, and if you
        want to keep practising you can reset to {STARTING_BALANCE.toLocaleString()} points once per day.
      </p>
      {check.allowed ? (
        <button
          className="btn-ghost mt-3"
          onClick={() => {
            const r = dailyReset();
            setMsg(r.ok ? `Balance reset to ${STARTING_BALANCE.toLocaleString()} play points.` : r.error);
          }}
        >
          Reset to {STARTING_BALANCE.toLocaleString()} play points
        </button>
      ) : (
        <p className="mt-2 text-ink-600">{check.reason}</p>
      )}
      {msg && <p className="mt-2 text-sea-700">{msg}</p>}
    </div>
  );
}
