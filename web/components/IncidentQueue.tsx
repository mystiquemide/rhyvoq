"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { Incident, IncidentStatus } from "@/lib/types";
import { short, uba, deadlineState } from "@/lib/format";
import { statusMeta } from "@/lib/status";
import { StatusPill } from "./ui";

const FILTERS: { label: string; test: (s: IncidentStatus) => boolean }[] = [
  { label: "All statuses", test: () => true },
  { label: "Actionable", test: (s) => ["ELIGIBLE_FOR_PROOF", "PROOF_REQUESTED", "PROOF_CONFIRMED", "EXECUTION_READY"].includes(s) },
  { label: "Confirmed", test: (s) => s === "DEFAULT_CONFIRMED" },
  { label: "Failed", test: (s) => ["PAYMENT_CHECK_FAILED", "PROOF_FAILED", "EXECUTION_FAILED", "INVALID_DATA"].includes(s) },
];

function DeadlineTag({ ts }: { ts: string }) {
  const state = deadlineState(ts);
  const color = state === "Passed" ? "var(--amber)" : state === "Invalid" ? "var(--coral)" : "var(--muted)";
  return <span className="mono text-[12px]" style={{ color }}>{state}</span>;
}

export function IncidentQueue({ initial, reachable }: { initial: Incident[]; reachable: boolean }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [syncNote, setSyncNote] = useState<string | null>(null);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return initial.filter((i) => {
      if (!FILTERS[filter].test(i.status)) return false;
      if (!q) return true;
      return i.redemptionRequestId.toLowerCase().includes(q) || i.agentVault.toLowerCase().includes(q) || String(i.id).includes(q);
    });
  }, [initial, query, filter]);

  async function sync() {
    setSyncing(true);
    setSyncNote(null);
    try {
      const res = await fetch("/api/backend/ingest", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setSyncNote(`Ingested ${data.result?.created ?? 0} new, ${data.result?.skipped ?? 0} existing`);
        router.refresh();
      } else {
        setSyncNote(data.message ?? data.error ?? `Sync unavailable (${res.status})`);
      }
    } catch {
      setSyncNote("Backend unreachable");
    } finally {
      setSyncing(false);
    }
  }

  const passedCount = initial.filter((i) => deadlineState(i.lastUnderlyingTimestamp) === "Passed").length;
  const openCount = initial.filter((i) => deadlineState(i.lastUnderlyingTimestamp) === "Window open").length;
  const actionableCount = initial.filter((i) => FILTERS[1].test(i.status)).length;

  return (
    <div className="mx-auto max-w-[1200px] px-6 py-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-6">
        <div>
          <div className="label mb-2">Rhyvoq / Incidents</div>
          <h1 className="text-[30px] md:text-[36px] font-medium tracking-[-0.01em]">Redemption incidents</h1>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={sync} disabled={syncing} className="btn">
            <span className={`dot ${syncing ? "dot-pending" : "dot-off"}`} />
            {syncing ? "Syncing" : "Sync Coston2"}
          </button>
        </div>
      </div>

      {reachable && initial.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-7 gap-y-2 mb-7 mono text-[12px]" style={{ color: "var(--muted)" }}>
          <span><span style={{ color: "var(--text)" }}>{initial.length}</span> total</span>
          <span><span style={{ color: "var(--amber)" }}>{passedCount}</span> deadline passed</span>
          <span><span style={{ color: "var(--text)" }}>{openCount}</span> window open</span>
          <span><span style={{ color: "var(--emerald)" }}>{actionableCount}</span> actionable</span>
        </div>
      )}

      <div className="flex flex-col md:flex-row gap-3 mb-6">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search request ID, agent vault, or incident #"
          className="flex-1 bg-transparent border px-4 py-2.5 text-[14px] mono outline-none focus:border-[var(--hairline-strong)]"
          style={{ borderColor: "var(--hairline)", color: "var(--text)" }}
        />
        <div className="flex gap-2 flex-wrap">
          {FILTERS.map((f, i) => (
            <button
              key={f.label}
              onClick={() => setFilter(i)}
              className="text-[13px] px-3 py-2.5 border transition-colors"
              style={{ borderColor: i === filter ? "var(--hairline-strong)" : "var(--hairline)", color: i === filter ? "var(--text)" : "var(--muted)" }}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {syncNote && (
        <div className="mb-5 mono text-[12px]" style={{ color: "var(--muted)" }}>{syncNote}</div>
      )}

      {!reachable ? (
        <div className="panel px-6 py-14 text-center">
          <div className="text-[15px]" style={{ color: "var(--coral)" }}>Backend unreachable</div>
          <div className="text-[13px] mt-2" style={{ color: "var(--muted)" }}>Expected Coston2 chain ID 114. Start the API and refresh.</div>
        </div>
      ) : rows.length === 0 ? (
        <div className="panel px-6 py-16 text-center">
          <div className="text-[15px]" style={{ color: "var(--text)" }}>
            {initial.length === 0 ? "No redemption incidents found on Coston2." : "No incidents match this filter."}
          </div>
          <div className="text-[13px] mt-2" style={{ color: "var(--muted)" }}>
            {initial.length === 0 ? "Run Sync Coston2 to ingest RedemptionRequested events." : "Clear the search or choose another status."}
          </div>
        </div>
      ) : (
        <div className="panel">
          <div className="hidden md:grid grid-cols-[120px_1fr_140px_120px_150px_20px] px-5 py-3 border-b label" style={{ borderColor: "var(--hairline)" }}>
            <span>Request</span><span>Agent vault</span><span>Value</span><span>Deadline</span><span>Status</span><span></span>
          </div>
          {rows.map((i) => {
            const meta = statusMeta(i.id, i.status);
            return (
              <Link
                key={i.id}
                href={`/incidents/${i.id}`}
                className="row-link group grid grid-cols-2 md:grid-cols-[120px_1fr_140px_120px_150px_20px] gap-y-2 items-center px-5 py-4 border-b"
                style={{ borderColor: "var(--hairline)" }}
              >
                <span className="mono text-[13px]" style={{ color: "var(--text)" }}>#{i.redemptionRequestId}</span>
                <span className="mono text-[13px] text-right md:text-left" style={{ color: "var(--muted)" }}>{short(i.agentVault)}</span>
                <span className="mono text-[13px]" style={{ color: "var(--muted)" }}>{uba(i.valueUBA)}</span>
                <span className="text-right md:text-left"><DeadlineTag ts={i.lastUnderlyingTimestamp} /></span>
                <span className="col-span-2 md:col-span-1 flex items-center justify-between md:justify-start gap-2 pt-1 md:pt-0">
                  <StatusPill label={meta.label} tone={meta.tone} />
                </span>
                <span aria-hidden className="hidden md:block text-right mono text-[13px] opacity-0 group-hover:opacity-100 transition-opacity" style={{ color: "var(--muted)" }}>→</span>
              </Link>
            );
          })}
        </div>
      )}

      <div className="mt-4 mono text-[12px]" style={{ color: "var(--muted-2)" }}>
        {reachable ? `${initial.length} indexed on Coston2 · testnet records` : ""}
      </div>
    </div>
  );
}
