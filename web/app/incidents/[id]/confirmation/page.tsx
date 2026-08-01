import Link from "next/link";
import { notFound } from "next/navigation";
import { fetchIncident, fetchEvidence } from "@/lib/api";
import { short, groupInt } from "@/lib/format";
import { explorerTx } from "@/lib/constants";
import { Field, ExplorerLink } from "@/components/ui";

export const dynamic = "force-dynamic";

function LifecycleRow({ done, label, active = false }: { done: boolean; label: string; active?: boolean }) {
  return (
    <div className="flex items-center gap-3 py-2.5">
      <span className={`dot ${done ? "dot-ok" : active ? "dot-pending" : "dot-off"}`} />
      <span className="text-[14px]" style={{ color: done || active ? "var(--text)" : "var(--muted-2)" }}>{label}</span>
    </div>
  );
}

export default async function ConfirmationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = await fetchIncident(id);
  if (!detail) notFound();
  const evidence = await fetchEvidence(id);
  const incident = detail.incident;
  const execution = [...detail.executions].reverse().find((e) => e.txHash) ?? detail.executions.at(-1) ?? null;
  const defaultEvent = evidence?.events.find((e) => e.name === "RedemptionDefault");

  const confirmed = execution?.status === "CONFIRMED";
  const failed = execution?.status === "FAILED";
  const submitted = execution?.status === "PENDING" || execution?.status === "PREPARED";
  const accent = confirmed ? "var(--emerald)" : failed ? "var(--coral)" : submitted ? "var(--amber)" : "var(--hairline-strong)";

  return (
    <div className="mx-auto max-w-[900px] px-6 py-10">
      <Link href={`/incidents/${id}`} className="mono text-[13px] inline-flex items-center gap-2 mb-8" style={{ color: "var(--muted)" }}>
        <span aria-hidden>←</span> Incident #{incident.redemptionRequestId}
      </Link>

      <h1 className="text-[28px] md:text-[34px] font-medium tracking-[-0.01em] mb-2">Action result</h1>

      {!execution ? (
        <p className="text-[15px] mb-10 max-w-[70ch]" style={{ color: "var(--muted)" }}>
          No default transaction has been submitted for this incident yet. Prepare and sign the action from execution review to record a result here.
        </p>
      ) : confirmed ? (
        <p className="text-[15px] mb-10" style={{ color: "var(--emerald)" }}>Confirmed onchain. RedemptionDefault event detected.</p>
      ) : failed ? (
        <p className="text-[15px] mb-10" style={{ color: "var(--coral)" }}>The protocol did not mark the incident complete.</p>
      ) : (
        <p className="text-[15px] mb-10" style={{ color: "var(--amber)" }}>Transaction submitted to Coston2. Waiting for the receipt and protocol event.</p>
      )}

      {execution?.txHash && (
        <div className="panel px-6 py-5 mb-5 flex items-center justify-between">
          <span className="label">Tx hash</span>
          <ExplorerLink href={explorerTx(execution.txHash)}>{short(execution.txHash, 12, 10)}</ExplorerLink>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-5 mb-5">
        <div className="panel px-6 py-6" style={{ borderLeft: `2px solid ${accent}` }}>
          <div className="label mb-4">Transaction lifecycle</div>
          <LifecycleRow done={Boolean(execution)} active={submitted} label="Submitted to Coston2" />
          <LifecycleRow done={confirmed || failed} active={submitted} label="Receipt confirmed" />
          <LifecycleRow done={Boolean(defaultEvent)} label="RedemptionDefault event confirmed" />
          {failed && (
            <div className="mt-4 pt-4 border-t mono text-[12px]" style={{ borderColor: "var(--hairline)", color: "var(--coral)" }}>
              Reason: {execution?.failureCode ?? "TRANSACTION_REVERTED"}
            </div>
          )}
        </div>

        <div className="panel px-6 py-6">
          <div className="label mb-4">Incident evidence</div>
          <div className="grid grid-cols-2 gap-y-5 gap-x-4">
            <Field label="Request ID" value={incident.redemptionRequestId} mono />
            <Field label="Status" value={incident.status.replaceAll("_", " ")} mono />
            <Field label="Payment checks" value={String(detail.paymentChecks.length)} mono />
            <Field label="Proof requests" value={String(detail.proofRequests.length)} mono />
            <Field label="Event" value={defaultEvent ? "RedemptionDefault" : "pending"} mono />
            <Field label="Evidence version" value={evidence?.evidenceVersion ?? "-"} mono />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <a href={`/api/backend/incidents/${id}/evidence`} target="_blank" rel="noreferrer" className={`btn ${confirmed ? "btn-primary" : ""}`}>
          Export evidence
          <span aria-hidden>↗</span>
        </a>
        {failed && (
          <Link href={`/incidents/${id}`} className="btn">Review incident</Link>
        )}
        {evidence && (
          <span className="mono text-[12px]" style={{ color: "var(--muted-2)" }}>generated {new Date(evidence.generatedAt).toISOString().replace("T", " ").replace(/\..+Z/, " UTC")}</span>
        )}
      </div>
    </div>
  );
}
