"use client";

import Link from "next/link";
import { useState } from "react";
import { useStore } from "@/lib/store";

/** Sign in / create account. New accounts need a display name and the 18+ confirmation. */
export default function JoinForm({ onJoined, initialMode = "signup" }: { onJoined?: () => void; initialMode?: "signup" | "signin" }) {
  const { signUp, signIn } = useStore();
  const [mode, setMode] = useState<"signup" | "signin">(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [is18, setIs18] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    if (mode === "signup") {
      const r = await signUp({ email, password, displayName: name, is18Confirmed: is18 });
      if (!r.ok) setError(r.error);
      else if (r.value.needsConfirmation) {
        setNotice(`Almost there — we sent a confirmation link to ${email.trim()}. Click it, then sign in here.`);
        setMode("signin");
      } else onJoined?.();
    } else {
      const r = await signIn(email, password);
      if (!r.ok) setError(r.error);
      else onJoined?.();
    }
    setBusy(false);
  }

  const canSubmit =
    email.includes("@") && password.length >= (mode === "signup" ? 8 : 1) && (mode === "signin" || (is18 && name.trim().length >= 2));

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/5 p-1 text-sm font-semibold">
        {(["signup", "signin"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setMode(m);
              setError(null);
            }}
            className={`rounded-lg py-1.5 ${mode === m ? "bg-white shadow-sm" : "text-ink-600"}`}
          >
            {m === "signup" ? "Create account" : "Sign in"}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="space-y-3">
        {mode === "signup" && (
          <p className="text-sm text-ink-600">
            Start with <strong>1,000 play points</strong>. Play money only — there is nothing to deposit and nothing to withdraw.
          </p>
        )}
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            className="input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {mode === "signup" && <p className="mt-0.5 text-xs text-ink-400">At least 8 characters.</p>}
        </div>
        {mode === "signup" && (
          <>
            <div>
              <label className="label" htmlFor="displayName">Display name (shown on the leaderboard)</label>
              <input id="displayName" className="input" value={name} maxLength={24} placeholder="e.g. DoublesDetective" onChange={(e) => setName(e.target.value)} />
            </div>
            <label className="flex items-start gap-2 text-sm">
              <input id="is18" type="checkbox" className="mt-0.5 h-4 w-4 accent-sea-600" checked={is18} onChange={(e) => setIs18(e.target.checked)} />
              <span>
                I confirm I am <strong>18 or older</strong>.
              </span>
            </label>
          </>
        )}
        {error && <p className="rounded-lg bg-no-50 px-3 py-2 text-sm text-no" role="alert">{error}</p>}
        {notice && <p className="rounded-lg bg-yes-50 px-3 py-2 text-sm text-yes" role="status">{notice}</p>}
        <button type="submit" className="btn-primary w-full" disabled={!canSubmit || busy}>
          {busy ? "Please wait…" : mode === "signup" ? "Create account — 1,000 play points" : "Sign in"}
        </button>
        <p className="text-xs text-ink-400">
          A learning prototype. Read <Link href="/responsible" className="underline">Responsible play</Link>.
        </p>
      </form>
    </div>
  );
}
