"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import JoinForm from "@/components/JoinForm";
import { Loading } from "@/components/ui";
import { fmtPoints } from "@/lib/markets";

export default function JoinPage() {
  const { ready, currentUser } = useStore();
  const router = useRouter();
  if (!ready) return <Loading />;
  return (
    <div className="mx-auto max-w-md card p-6">
      <h1 className="text-2xl font-extrabold">Join Trini Predict</h1>
      {currentUser ? (
        <div className="mt-3 space-y-3 text-sm">
          <p>
            You&apos;re in as <strong>{currentUser.displayName}</strong> with {fmtPoints(currentUser.playBalance)}.
          </p>
          <Link href="/" className="btn-primary w-full">Browse markets</Link>
        </div>
      ) : (
        <div className="mt-3">
          <JoinForm onJoined={() => router.push("/")} />
        </div>
      )}
    </div>
  );
}
