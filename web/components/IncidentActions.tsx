"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { Incident } from "@/lib/types";
import { statusMeta, type Tone } from "@/lib/status";

const accent: Record<Tone, string> = {
  neutral: "var(--hairline-strong)",
  pending: "var(--amber)",
  ok: "var(--emerald)",
  fail: "var(--coral)",
};

type Call = { path: string; label: string };

function callsFor(incident: Incident): Call[] {
  const base = `incidents/${incident.id}`;
  switch (incident.status) {
    case "ELIGIBLE_FOR_PROOF":
      return [{ path: `${base}/payment-check`, label: "Run XRP payment check" }];
    case "PAYMENT_CHECK_FAILED":
      return [{ path: `${base}/payment-check`, label: "Retry payment check" }];
    case "PROOF_REQUESTED":
      return [{ path: `${base}/proof-submit`, label: "Submit FDC proof" }];
    default:
      return [];
  }
}

export function IncidentActions({ incident }: { incident: Incident }) {
  const router = useRouter();
  const meta = statusMeta(incident.id, incident.status);
  const calls = callsFor(incident);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [noteTone, setNoteTone] = useState<"muted" | "fail">("muted");

  async function run(call: Call) {
    setBusy(call.path);
    setNote(null);
    try {
      const res = await fetch(`/api/backend/${call.path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setNoteTone("muted");
        setNote("Backend accepted the request. Refreshing incident state.");
        router.refresh();
      } else {
        setNoteTone("fail");
        setNote(data.message ?? data.error ?? `Request failed (${res.status})`);
      }
    } catch {
      setNoteTone("fail");
      setNote("Backend unreachable");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="panel px-6 py-6" style={{ borderLeft: `2px solid ${accent[meta.tone]}` }}>
      <div className="label mb-3">Next permitted action</div>
      <p className="text-[15px] mb-5" style={{ color: "var(--text)" }}>{meta.headline}</p>
      <div className="flex flex-wrap items-center gap-3">
        {meta.action?.href && meta.action.kind !== "none" && (
          <Link href={meta.action.href} className={`btn ${meta.action.kind === "primary" ? "btn-primary" : ""}`}>
            {meta.action.label}
            <span aria-hidden>→</span>
          </Link>
        )}
        {calls.map((c) => (
          <button key={c.path} onClick={() => run(c)} disabled={busy !== null} className="btn">
            {busy === c.path ? "Working" : c.label}
          </button>
        ))}
        {meta.action?.kind === "none" && calls.length === 0 && (
          <span className="mono text-[13px]" style={{ color: "var(--muted)" }}>{meta.action.label}</span>
        )}
      </div>
      {note && (
        <div className="mt-4 mono text-[12px]" style={{ color: noteTone === "fail" ? "var(--coral)" : "var(--muted)" }}>{note}</div>
      )}
    </div>
  );
}
