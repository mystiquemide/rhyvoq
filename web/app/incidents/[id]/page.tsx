import Link from "next/link";
import { notFound } from "next/navigation";
import { fetchIncident, fetchEvidence } from "@/lib/api";
import { statusMeta, WORKFLOW_STEPS } from "@/lib/status";
import { short, uba, groupInt, fmtTimestamp, deadlineState } from "@/lib/format";
import { explorerTx, explorerAddress } from "@/lib/constants";
import { Field, StatusPill, ExplorerLink } from "@/components/ui";
import { IncidentActions } from "@/components/IncidentActions";

export const dynamic = "force-dynamic";

export default async function IncidentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = await fetchIncident(id);
  if (!detail) notFound();
  const evidence = await fetchEvidence(id);
  const incident = detail.incident;
  const meta = statusMeta(incident.id, incident.status);
  const dstate = deadlineState(incident.lastUnderlyingTimestamp);

  return (
    <div className="mx-auto max-w-[1200px] px-6 py-10">
      <Link href="/incidents" className="mono text-[13px] inline-flex items-center gap-2 mb-8" style={{ color: "var(--muted)" }}>
        <span aria-hidden>←</span> Incidents
      </Link>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-2">
        <h1 className="text-[28px] md:text-[34px] font-medium tracking-[-0.01em] mono">Incident #{incident.redemptionRequestId}</h1>
        <StatusPill label={meta.label} tone={meta.tone} />
      </div>
      <p className="text-[15px] mb-10 max-w-[70ch]" style={{ color: "var(--muted)" }}>{meta.headline}</p>

      <div className="grid md:grid-cols-2 gap-5 mb-5">
        <div className="panel px-6 py-6">
          <div className="label mb-5">Request</div>
          <div className="grid grid-cols-2 gap-y-5 gap-x-4">
            <Field label="Request ID" value={incident.redemptionRequestId} mono />
            <Field label="Chain" value={`${incident.chainId}`} mono />
            <Field label="Agent vault" value={<ExplorerLink href={explorerAddress(incident.agentVault)}>{short(incident.agentVault)}</ExplorerLink>} />
            <Field label="Redeemer" value={<ExplorerLink href={explorerAddress(incident.redeemer)}>{short(incident.redeemer)}</ExplorerLink>} />
            <Field label="Value" value={uba(incident.valueUBA)} mono />
            <Field label="Fee" value={uba(incident.feeUBA)} mono />
            <Field label="XRP destination" value={<span title={incident.underlyingAddress}>{short(incident.underlyingAddress, 8, 6)}</span>} mono />
            <Field label="Payment reference" value={short(incident.paymentReference, 8, 6)} mono />
          </div>
        </div>

        <div className="panel px-6 py-6">
          <div className="label mb-5">Redemption deadlines</div>
          <div className="grid grid-cols-2 gap-y-5 gap-x-4">
            <Field label="First block" value={groupInt(incident.firstUnderlyingBlock)} mono />
            <Field label="Last block" value={groupInt(incident.lastUnderlyingBlock)} mono />
            <Field label="Timestamp deadline" value={fmtTimestamp(incident.lastUnderlyingTimestamp)} mono />
            <Field
              label="Window"
              value={<span style={{ color: dstate === "Passed" ? "var(--amber)" : dstate === "Invalid" ? "var(--coral)" : "var(--muted)" }}>{dstate}</span>}
              mono
            />
          </div>
          <div className="mt-6 pt-5 border-t" style={{ borderColor: "var(--hairline)" }}>
            <Field
              label="Source transaction"
              value={incident.sourceTxHash
                ? <ExplorerLink href={explorerTx(incident.sourceTxHash)}>{short(incident.sourceTxHash, 10, 8)}</ExplorerLink>
                : <span style={{ color: "var(--muted-2)" }}>not recorded</span>}
            />
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-[1fr_1.1fr] gap-5 mb-5">
        <div className="panel px-6 py-6">
          <div className="label mb-5">Workflow</div>
          <ol className="space-y-3">
            {(() => {
              const reached = WORKFLOW_STEPS.map((s) => s.reached(incident.status));
              const currentIndex = reached.lastIndexOf(true);
              return WORKFLOW_STEPS.map((step, idx) => {
                const done = reached[idx];
                const current = idx === currentIndex;
                return (
                  <li key={step.key} className="flex items-center gap-3">
                    <span className={`dot ${done ? "dot-ok" : "dot-off"}`} />
                    <span className="text-[14px]" style={{ color: current ? "var(--emerald)" : done ? "var(--text)" : "var(--muted-2)" }}>{step.label}</span>
                  </li>
                );
              });
            })()}
          </ol>
        </div>

        <div className="panel px-6 py-6">
          <div className="label mb-5">Evidence</div>
          <div className="space-y-3">
            {evidence?.events.map((e, idx) => (
              <div key={idx} className="flex items-center justify-between">
                <span className="text-[14px]" style={{ color: "var(--text)" }}>{e.name}</span>
                {e.transactionHash
                  ? <ExplorerLink href={explorerTx(e.transactionHash)}>{short(e.transactionHash, 8, 6)}</ExplorerLink>
                  : <span className="mono text-[12px]" style={{ color: "var(--muted-2)" }}>{e.evidence.replaceAll("_", " ")}</span>}
              </div>
            ))}
            <div className="pt-3 mt-1 border-t grid grid-cols-3 gap-3" style={{ borderColor: "var(--hairline)" }}>
              <Field label="Payment checks" value={String(detail.paymentChecks.length)} mono />
              <Field label="Proof requests" value={String(detail.proofRequests.length)} mono />
              <Field label="Executions" value={String(detail.executions.length)} mono />
            </div>
          </div>
        </div>
      </div>

      <IncidentActions incident={incident} />

      {detail.operations.length > 0 && (
        <div className="panel px-6 py-6 mt-5">
          <div className="label mb-4">Operation audit trail</div>
          <div className="space-y-2">
            {detail.operations.slice(-8).map((op) => (
              <div key={op.id} className="grid grid-cols-[1fr_auto_auto] gap-4 items-center mono text-[12px]" style={{ color: "var(--muted)" }}>
                <span style={{ color: "var(--text)" }}>{op.operation}</span>
                <span>{op.stateFrom ?? "-"} → {op.stateTo ?? "-"}</span>
                <span style={{ color: op.responseStatus && op.responseStatus >= 400 ? "var(--coral)" : "var(--muted)" }}>{op.resultCode ?? op.status}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
