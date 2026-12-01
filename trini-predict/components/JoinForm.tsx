"use client";

import Link from "next/link";
import { useState } from "react";
import { useStore } from "@/lib/store";

export default function JoinForm({ onJoined, compact = false }: { onJoined?: () => void; compact?: boolean }) {
  const { signUp } = useStore();
  const [name, setName] = useState("");
  const [is18, setIs18] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = signUp(name, is18);
    if (!r.ok) setError(r.error);
    else {
      setError(null);
      onJoined?.();
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {!compact && (
        <p className="text-sm text-ink-600">
          Pick a display name and start with <strong>1,000 play points</strong>. Play money only — there is nothing to deposit
          and nothing to withdraw.
        </p>
      )}
      <div>
        <label className="label" htmlFor="displayName">Display name</label>
        <input
          id="displayName"
          className="input"
          value={name}
          maxLength={24}
          placeholder="e.g. DoublesDetective"
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-sea-600" checked={is18} onChange={(e) => setIs18(e.target.checked)} />
        <span>
          I confirm I am <strong>18 or older</strong>.
        </span>
      </label>
      {error && <p className="rounded-lg bg-no-50 px-3 py-2 text-sm text-no">{error}</p>}
      <button type="submit" className="btn-primary w-full" disabled={!is18 || name.trim().length < 2}>
        Join with 1,000 play points
      </button>
      <p className="text-xs text-ink-400">
        By joining you agree this is a learning prototype. Read <Link href="/responsible" className="underline">Responsible play</Link>.
      </p>
    </form>
  );
}
