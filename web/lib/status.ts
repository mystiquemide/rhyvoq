import type { IncidentStatus } from "./types";

export type Tone = "neutral" | "pending" | "ok" | "fail";

export interface StatusMeta {
  label: string;
  tone: Tone;
  headline: string;
  action: { label: string; href?: string; kind: "primary" | "quiet" | "none" } | null;
}

export function statusMeta(id: number, status: IncidentStatus): StatusMeta {
  const base = `/incidents/${id}`;
  switch (status) {
    case "DISCOVERED":
      return { label: "Discovered", tone: "neutral", headline: "Redemption discovered. Waiting for the payment window to pass.", action: { label: "Wait for deadline", kind: "none" } };
    case "PAYMENT_WINDOW_OPEN":
      return { label: "Window open", tone: "pending", headline: "Payment window is still open. No default action yet.", action: { label: "Show deadline status", kind: "none" } };
    case "ELIGIBLE_FOR_PROOF":
      return { label: "Eligible", tone: "pending", headline: "Both deadlines passed. Check for an XRP payment before proving.", action: { label: "Check XRP payment", href: base, kind: "primary" } };
    case "PAYMENT_FOUND":
      return { label: "Paid", tone: "ok", headline: "A matching XRP payment was found. No default is owed.", action: { label: "View payment evidence", href: `${base}`, kind: "quiet" } };
    case "PROOF_REQUESTED":
      return { label: "Proof requested", tone: "pending", headline: "FDC proof requested. Submit or poll for confirmation.", action: { label: "Submit or poll proof", href: base, kind: "primary" } };
    case "PROOF_CONFIRMED":
      return { label: "Proof confirmed", tone: "ok", headline: "Redemption request is ready for operator review.", action: { label: "Review default", href: `${base}/review`, kind: "primary" } };
    case "EXECUTION_READY":
      return { label: "Execution ready", tone: "ok", headline: "Default action prepared. Open execution review to sign.", action: { label: "Open execution review", href: `${base}/review`, kind: "primary" } };
    case "EXECUTION_PENDING":
      return { label: "Execution pending", tone: "pending", headline: "Transaction sent to Coston2. Waiting for the receipt.", action: { label: "Open confirmation", href: `${base}/confirmation`, kind: "quiet" } };
    case "DEFAULT_CONFIRMED":
      return { label: "Confirmed", tone: "ok", headline: "RedemptionDefault confirmed onchain.", action: { label: "Open confirmation evidence", href: `${base}/confirmation`, kind: "primary" } };
    case "PAYMENT_CHECK_FAILED":
      return { label: "Check failed", tone: "fail", headline: "Payment check failed. Review the reason and retry safely.", action: { label: "Retry payment check", href: base, kind: "quiet" } };
    case "PROOF_FAILED":
      return { label: "Proof failed", tone: "fail", headline: "Proof failed. Review the reason and retry safely.", action: { label: "Review reason", href: base, kind: "quiet" } };
    case "EXECUTION_FAILED":
      return { label: "Execution failed", tone: "fail", headline: "The protocol did not mark the incident complete.", action: { label: "Review incident", href: base, kind: "quiet" } };
    case "INVALID_DATA":
      return { label: "Invalid data", tone: "fail", headline: "Redemption record failed validation.", action: { label: "Review incident", href: base, kind: "quiet" } };
    default:
      return { label: status, tone: "neutral", headline: status, action: null };
  }
}

export const WORKFLOW_STEPS: { key: string; label: string; reached: (s: IncidentStatus) => boolean }[] = [
  { key: "discovered", label: "Redemption discovered", reached: () => true },
  { key: "window", label: "Payment window passed", reached: (s) => !["DISCOVERED", "PAYMENT_WINDOW_OPEN"].includes(s) },
  { key: "xrp", label: "XRP payment checked", reached: (s) => ["PAYMENT_FOUND", "PROOF_REQUESTED", "PROOF_CONFIRMED", "EXECUTION_READY", "EXECUTION_PENDING", "DEFAULT_CONFIRMED", "PROOF_FAILED", "EXECUTION_FAILED"].includes(s) },
  { key: "proofreq", label: "FDC proof requested", reached: (s) => ["PROOF_REQUESTED", "PROOF_CONFIRMED", "EXECUTION_READY", "EXECUTION_PENDING", "DEFAULT_CONFIRMED", "EXECUTION_FAILED"].includes(s) },
  { key: "proofok", label: "FDC proof confirmed", reached: (s) => ["PROOF_CONFIRMED", "EXECUTION_READY", "EXECUTION_PENDING", "DEFAULT_CONFIRMED", "EXECUTION_FAILED"].includes(s) },
  { key: "default", label: "Default action confirmed", reached: (s) => s === "DEFAULT_CONFIRMED" },
];
