import { DatabaseSync } from "node:sqlite";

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

export type ProofRequestStatus = "PENDING" | "CONFIRMED" | "REJECTED" | "FAILED";
export type ExecutionMode = "manual" | "testnet_operator_key";
export type ExecutionStatus = "PREPARED" | "PENDING" | "CONFIRMED" | "FAILED";

export interface CreateIncidentInput {
  chainId: number;
  assetManagerAddress: string;
  redemptionRequestId: bigint;
  agentVault: string;
  redeemer: string;
  underlyingAddress: string;
  paymentReference: string;
  valueUBA: bigint;
  firstUnderlyingBlock: bigint;
  lastUnderlyingBlock: bigint;
  lastUnderlyingTimestamp: bigint;
  status: IncidentStatus;
  sourceTxHash?: string | null;
}

export interface IncidentRecord extends CreateIncidentInput {
  id: number;
  sourceTxHash: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePaymentCheckInput {
  incidentId: number;
  provider: string;
  matched: boolean;
  transactionHash?: string | null;
  rawReference?: string | null;
  errorCode?: string | null;
}

export interface PaymentCheckRecord extends CreatePaymentCheckInput {
  id: number;
  transactionHash: string | null;
  rawReference: string | null;
  errorCode: string | null;
  checkedAt: string;
}

export interface CreateProofRequestInput {
  incidentId: number;
  attestationType: string;
  requestPayloadHash: string;
  requestId?: string | null;
  status: ProofRequestStatus;
  proofPayloadHash?: string | null;
}

export interface ProofRequestRecord extends CreateProofRequestInput {
  id: number;
  requestId: string | null;
  proofPayloadHash: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateExecutionInput {
  incidentId: number;
  executorAddress: string;
  mode: ExecutionMode;
  txHash?: string | null;
  status: ExecutionStatus;
  failureCode?: string | null;
  submittedAt?: string | null;
  confirmedAt?: string | null;
}

export interface ExecutionRecord extends CreateExecutionInput {
  id: number;
  txHash: string | null;
  failureCode: string | null;
  submittedAt: string | null;
  confirmedAt: string | null;
}

const SCHEMA = `
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS incidents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chain_id INTEGER NOT NULL,
    asset_manager_address TEXT NOT NULL,
    redemption_request_id TEXT NOT NULL,
    agent_vault TEXT NOT NULL,
    redeemer TEXT NOT NULL,
    underlying_address TEXT NOT NULL,
    payment_reference TEXT NOT NULL,
    value_uba TEXT NOT NULL,
    first_underlying_block TEXT NOT NULL,
    last_underlying_block TEXT NOT NULL,
    last_underlying_timestamp TEXT NOT NULL,
    status TEXT NOT NULL,
    source_tx_hash TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (chain_id, asset_manager_address, redemption_request_id)
  );

  CREATE TABLE IF NOT EXISTS payment_checks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    incident_id INTEGER NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
    provider TEXT NOT NULL,
    matched INTEGER NOT NULL CHECK (matched IN (0, 1)),
    transaction_hash TEXT,
    checked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    raw_reference TEXT,
    error_code TEXT
  );

  CREATE TABLE IF NOT EXISTS proof_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    incident_id INTEGER NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
    attestation_type TEXT NOT NULL,
    request_payload_hash TEXT NOT NULL,
    request_id TEXT,
    status TEXT NOT NULL,
    proof_payload_hash TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS executions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    incident_id INTEGER NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
    executor_address TEXT NOT NULL,
    mode TEXT NOT NULL,
    tx_hash TEXT,
    status TEXT NOT NULL,
    failure_code TEXT,
    submitted_at TEXT,
    confirmed_at TEXT
  );

  CREATE UNIQUE INDEX IF NOT EXISTS executions_one_active_per_incident
    ON executions (incident_id)
    WHERE status IN ('PREPARED', 'PENDING', 'CONFIRMED');
`;

type Row = Record<string, unknown>;

function row(value: unknown): Row {
  if (!value || typeof value !== "object") {
    throw new Error("Expected a SQLite row");
  }
  return value as Row;
}

function text(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("Expected a SQLite text value");
  }
  return value;
}

function nullableText(value: unknown): string | null {
  return value === null ? null : text(value);
}

function integer(value: unknown): number {
  if (typeof value !== "number") {
    throw new Error("Expected a SQLite integer value");
  }
  return value;
}

function bigintText(value: unknown): bigint {
  return BigInt(text(value));
}

function booleanInteger(value: unknown): boolean {
  return integer(value) === 1;
}

export class RhyvoqDatabase {
  private readonly database: DatabaseSync;

  constructor(filename = ":memory:") {
    this.database = new DatabaseSync(filename);
    this.database.exec(SCHEMA);
  }

  close(): void {
    this.database.close();
  }

  createIncident(input: CreateIncidentInput): IncidentRecord {
    this.database.prepare(`
      INSERT INTO incidents (
        chain_id, asset_manager_address, redemption_request_id, agent_vault, redeemer,
        underlying_address, payment_reference, value_uba, first_underlying_block,
        last_underlying_block, last_underlying_timestamp, status, source_tx_hash
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      input.chainId,
      input.assetManagerAddress,
      input.redemptionRequestId.toString(),
      input.agentVault,
      input.redeemer,
      input.underlyingAddress,
      input.paymentReference,
      input.valueUBA.toString(),
      input.firstUnderlyingBlock.toString(),
      input.lastUnderlyingBlock.toString(),
      input.lastUnderlyingTimestamp.toString(),
      input.status,
      input.sourceTxHash ?? null,
    );

    return this.getIncidentById(Number(this.database.prepare("SELECT last_insert_rowid() AS id").get()?.id));
  }

  getIncidentById(id: number): IncidentRecord {
    const result = this.database.prepare("SELECT * FROM incidents WHERE id = ?").get(id);
    if (!result) {
      throw new Error(`Incident ${id} not found`);
    }
    const record = row(result);
    return {
      id: integer(record.id),
      chainId: integer(record.chain_id),
      assetManagerAddress: text(record.asset_manager_address),
      redemptionRequestId: bigintText(record.redemption_request_id),
      agentVault: text(record.agent_vault),
      redeemer: text(record.redeemer),
      underlyingAddress: text(record.underlying_address),
      paymentReference: text(record.payment_reference),
      valueUBA: bigintText(record.value_uba),
      firstUnderlyingBlock: bigintText(record.first_underlying_block),
      lastUnderlyingBlock: bigintText(record.last_underlying_block),
      lastUnderlyingTimestamp: bigintText(record.last_underlying_timestamp),
      status: text(record.status) as IncidentStatus,
      sourceTxHash: nullableText(record.source_tx_hash),
      createdAt: text(record.created_at),
      updatedAt: text(record.updated_at),
    };
  }

  findIncident(chainId: number, assetManagerAddress: string, redemptionRequestId: bigint): IncidentRecord | null {
    const result = this.database.prepare(`
      SELECT id FROM incidents
      WHERE chain_id = ? AND asset_manager_address = ? AND redemption_request_id = ?
    `).get(chainId, assetManagerAddress, redemptionRequestId.toString());
    return result ? this.getIncidentById(integer(row(result).id)) : null;
  }

  createPaymentCheck(input: CreatePaymentCheckInput): PaymentCheckRecord {
    const result = this.database.prepare(`
      INSERT INTO payment_checks (
        incident_id, provider, matched, transaction_hash, raw_reference, error_code
      ) VALUES (?, ?, ?, ?, ?, ?)
      RETURNING *
    `).get(
      input.incidentId,
      input.provider,
      input.matched ? 1 : 0,
      input.transactionHash ?? null,
      input.rawReference ?? null,
      input.errorCode ?? null,
    );
    return this.paymentCheckFromRow(result);
  }

  listPaymentChecks(incidentId: number): PaymentCheckRecord[] {
    return this.database.prepare(
      "SELECT * FROM payment_checks WHERE incident_id = ? ORDER BY id",
    ).all(incidentId).map((result) => this.paymentCheckFromRow(result));
  }

  createProofRequest(input: CreateProofRequestInput): ProofRequestRecord {
    const result = this.database.prepare(`
      INSERT INTO proof_requests (
        incident_id, attestation_type, request_payload_hash, request_id, status, proof_payload_hash
      ) VALUES (?, ?, ?, ?, ?, ?)
      RETURNING *
    `).get(
      input.incidentId,
      input.attestationType,
      input.requestPayloadHash,
      input.requestId ?? null,
      input.status,
      input.proofPayloadHash ?? null,
    );
    return this.proofRequestFromRow(result);
  }

  listProofRequests(incidentId: number): ProofRequestRecord[] {
    return this.database.prepare(
      "SELECT * FROM proof_requests WHERE incident_id = ? ORDER BY id",
    ).all(incidentId).map((result) => this.proofRequestFromRow(result));
  }

  createExecution(input: CreateExecutionInput): ExecutionRecord {
    const result = this.database.prepare(`
      INSERT INTO executions (
        incident_id, executor_address, mode, tx_hash, status, failure_code, submitted_at, confirmed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      RETURNING *
    `).get(
      input.incidentId,
      input.executorAddress,
      input.mode,
      input.txHash ?? null,
      input.status,
      input.failureCode ?? null,
      input.submittedAt ?? null,
      input.confirmedAt ?? null,
    );
    return this.executionFromRow(result);
  }

  listExecutions(incidentId: number): ExecutionRecord[] {
    return this.database.prepare(
      "SELECT * FROM executions WHERE incident_id = ? ORDER BY id",
    ).all(incidentId).map((result) => this.executionFromRow(result));
  }

  private paymentCheckFromRow(value: unknown): PaymentCheckRecord {
    const record = row(value);
    return {
      id: integer(record.id),
      incidentId: integer(record.incident_id),
      provider: text(record.provider),
      matched: booleanInteger(record.matched),
      transactionHash: nullableText(record.transaction_hash),
      rawReference: nullableText(record.raw_reference),
      errorCode: nullableText(record.error_code),
      checkedAt: text(record.checked_at),
    };
  }

  private proofRequestFromRow(value: unknown): ProofRequestRecord {
    const record = row(value);
    return {
      id: integer(record.id),
      incidentId: integer(record.incident_id),
      attestationType: text(record.attestation_type),
      requestPayloadHash: text(record.request_payload_hash),
      requestId: nullableText(record.request_id),
      status: text(record.status) as ProofRequestStatus,
      proofPayloadHash: nullableText(record.proof_payload_hash),
      createdAt: text(record.created_at),
      updatedAt: text(record.updated_at),
    };
  }

  private executionFromRow(value: unknown): ExecutionRecord {
    const record = row(value);
    return {
      id: integer(record.id),
      incidentId: integer(record.incident_id),
      executorAddress: text(record.executor_address),
      mode: text(record.mode) as ExecutionMode,
      txHash: nullableText(record.tx_hash),
      status: text(record.status) as ExecutionStatus,
      failureCode: nullableText(record.failure_code),
      submittedAt: nullableText(record.submitted_at),
      confirmedAt: nullableText(record.confirmed_at),
    };
  }
}
