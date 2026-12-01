"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import { canReset, todayKey } from "@/lib/trades";
import { RESET_THRESHOLD, STARTING_BALANCE } from "@/lib/markets";

/** Shown only when a user has run out. Calm wording — no loss-chasing prompts. */
export default function ResetPanel() {
  const { currentUser, dailyReset } = useStore();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!currentUser || currentUser.playBalance >= RESET_THRESHOLD) return msg ? <p className="text-sm text-sea-700">{msg}</p> : null;
  // The server decides "today" in Trinidad time; this is only a hint for the button.
  const tt = new Date().toLocaleDateString("en-CA", { timeZone: "America/Port_of_Spain" });
  const check = canReset(currentUser, tt || todayKey());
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
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const r = await dailyReset();
            setMsg(r.ok ? `Balance reset to ${STARTING_BALANCE.toLocaleString()} play points.` : r.error);
            setBusy(false);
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
