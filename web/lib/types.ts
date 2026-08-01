export type IncidentStatus =
  | "DISCOVERED"
  | "PAYMENT_WINDOW_OPEN"
  | "PAYMENT_FOUND"
  | "ELIGIBLE_FOR_PROOF"
  | "PROOF_REQUESTED"
  | "PROOF_CONFIRMED"
  | "EXECUTION_READY"
  | "EXECUTION_PENDING"
  | "DEFAULT_CONFIRMED"
  | "INVALID_DATA"
  | "PAYMENT_CHECK_FAILED"
  | "PROOF_FAILED"
  | "EXECUTION_FAILED";

export interface Incident {
  id: number;
  chainId: number;
  assetManagerAddress: string;
  redemptionRequestId: string;
  agentVault: string;
  redeemer: string;
  underlyingAddress: string;
  paymentReference: string;
  valueUBA: string;
  feeUBA: string;
  firstUnderlyingBlock: string;
  lastUnderlyingBlock: string;
  lastUnderlyingTimestamp: string;
  status: IncidentStatus;
  sourceTxHash: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentCheck {
  id: number;
  incidentId: number;
  provider: string;
  matched: boolean;
  transactionHash: string | null;
  rawReference: string | null;
  errorCode: string | null;
  checkedAt: string;
}

export interface ProofRequest {
  id: number;
  incidentId: number;
  attestationType: string;
  requestPayloadHash: string;
  requestId: string | null;
  votingRoundId: string | null;
  requestBytes: string | null;
  status: "PENDING" | "CONFIRMED" | "REJECTED" | "FAILED";
  proofPayloadHash: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExecutionRecord {
  id: number;
  incidentId: number;
  executorAddress: string;
  mode: "manual" | "testnet_operator_key";
  txHash: string | null;
  status: "PREPARED" | "PENDING" | "CONFIRMED" | "FAILED";
  failureCode: string | null;
  submittedAt: string | null;
  confirmedAt: string | null;
}

export interface OperationRecord {
  id: number;
  operation: string;
  status: string;
  stateFrom: string | null;
  stateTo: string | null;
  resultCode: string | null;
  durationMs: number | null;
  txHash: string | null;
  responseStatus: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface Health {
  status: string;
  service: string;
  version: string;
  network: { name: string; chainId: number };
  executionMode: "manual" | "testnet_operator_key";
  providers: {
    flareRpcConfigured: boolean;
    xrplRpcConfigured: boolean;
    fdcConfigured: boolean;
  };
}

export interface IncidentDetail {
  incident: Incident;
  paymentChecks: PaymentCheck[];
  proofRequests: ProofRequest[];
  executions: ExecutionRecord[];
  operations: OperationRecord[];
}

export interface EvidenceEvent {
  name: string;
  transactionHash: string | null;
  evidence: string;
}

export interface Evidence {
  evidenceVersion: string;
  generatedAt: string;
  protocol: { chainId: number; assetManager: string };
  incident: Incident;
  events: EvidenceEvent[];
  paymentChecks: PaymentCheck[];
  proofRequests: ProofRequest[];
  executions: ExecutionRecord[];
  operations: OperationRecord[];
}
