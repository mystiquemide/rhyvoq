import Link from "next/link";
import { notFound } from "next/navigation";
import { fetchIncident } from "@/lib/api";
import { statusMeta } from "@/lib/status";
import { short, groupInt } from "@/lib/format";
import { FXRP_ASSET_MANAGER, explorerAddress } from "@/lib/constants";
import { Field, StatusPill, ExplorerLink } from "@/components/ui";
import { WalletPanel } from "@/components/WalletPanel";

export const dynamic = "force-dynamic";

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = await fetchIncident(id);
  if (!detail) notFound();
  const incident = detail.incident;
  const meta = statusMeta(incident.id, incident.status);
  const confirmedProof = detail.proofRequests.find((p) => p.status === "CONFIRMED");
  const ready = incident.status === "PROOF_CONFIRMED" || incident.status === "EXECUTION_READY";

  return (
    <div className="mx-auto max-w-[1100px] px-6 py-10">
      <Link href={`/incidents/${id}`} className="mono text-[13px] inline-flex items-center gap-2 mb-8" style={{ color: "var(--muted)" }}>
        <span aria-hidden>←</span> Incident #{incident.redemptionRequestId}
      </Link>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-2">
        <h1 className="text-[28px] md:text-[34px] font-medium tracking-[-0.01em]">Review default action</h1>
        <StatusPill label={meta.label} tone={meta.tone} />
      </div>
      <p className="text-[15px] mb-10 max-w-[70ch]" style={{ color: "var(--muted)" }}>
        Confirm the exact protocol call before signing. This is the last step the console shows before the wallet opens.
      </p>

      {!ready && (
        <div className="panel px-6 py-6 mb-5" style={{ borderColor: "var(--amber)" }}>
          <div className="flex items-center gap-3 mb-2">
            <span className="dot dot-pending" />
            <span className="text-[14px]" style={{ color: "var(--text)" }}>Not ready for execution</span>
          </div>
          <p className="text-[13px]" style={{ color: "var(--muted)" }}>
            The FDC proof must be confirmed and both deadlines passed before the default action can be prepared. Current state is {meta.label}.
          </p>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-5 mb-5">
        <div className="panel px-6 py-6">
          <div className="label mb-5">Action</div>
          <div className="space-y-5">
            <Field label="Function" value="redemptionPaymentDefault" mono />
            <Field label="Contract" value={<ExplorerLink href={explorerAddress(FXRP_ASSET_MANAGER)}>{short(FXRP_ASSET_MANAGER, 10, 8)}</ExplorerLink>} />
            <div className="grid grid-cols-2 gap-4">
              <Field label="Request ID" value={incident.redemptionRequestId} mono />
              <Field label="Native value" value="0 CFLR" mono />
            </div>
            <Field label="Gas" value={<span style={{ color: "var(--muted-2)" }}>estimated in wallet at signing</span>} mono />
          </div>
        </div>

        <div className="panel px-6 py-6">
          <div className="label mb-5">Proof binding</div>
          {confirmedProof ? (
            <div className="space-y-5">
              <Field label="Attestation" value="ReferencedPaymentNonexistence" />
              <Field label="Source" value="testXRP" mono />
              <Field label="Voting round" value={confirmedProof.votingRoundId ? groupInt(confirmedProof.votingRoundId) : "-"} mono />
              <Field label="Proof hash" value={short(confirmedProof.proofPayloadHash, 10, 8)} mono />
            </div>
          ) : (
            <div>
              <div className="flex items-center gap-3 mb-2">
                <span className="dot dot-off" />
                <span className="text-[14px]" style={{ color: "var(--text)" }}>No confirmed proof bound yet</span>
              </div>
              <p className="text-[13px]" style={{ color: "var(--muted)" }}>
                The console binds the confirmed FDC proof to this request before signing. A proof from another incident cannot reach this screen.
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="max-w-[520px]">
        <WalletPanel ready={ready && Boolean(confirmedProof)} incidentId={incident.id} proofRequestId={confirmedProof?.id ?? null} />
      </div>
    </div>
  );
}
