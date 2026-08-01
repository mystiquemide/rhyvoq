import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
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
export type OperationStatus = "IN_PROGRESS" | "COMPLETED" | "FAILED";

export interface CreateIncidentInput {
  chainId: number;
  assetManagerAddress: string;
  redemptionRequestId: bigint;
  agentVault: string;
  redeemer: string;
  underlyingAddress: string;
  paymentReference: string;
  valueUBA: bigint;
  feeUBA: bigint;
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
  votingRoundId?: bigint | null;
  requestBytes?: string | null;
  submissionTxHash?: string | null;
  submittedAt?: string | null;
  submissionBlockTimestamp?: bigint | null;
  status: ProofRequestStatus;
  proofPayloadHash?: string | null;
  proofPayload?: string | null;
}

export interface ProofRequestRecord extends CreateProofRequestInput {
  id: number;
  requestId: string | null;
  votingRoundId: bigint | null;
  requestBytes: string | null;
  submissionTxHash: string | null;
  submittedAt: string | null;
  submissionBlockTimestamp: bigint | null;
  proofPayloadHash: string | null;
  proofPayload: string | null;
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

export interface CreateOperationInput {
  operationKey: string;
  operationId: string;
  operation: string;
  incidentId?: number | null;
  stateFrom?: string | null;
}

export interface OperationRecord extends CreateOperationInput {
  id: number;
  incidentId: number | null;
  status: OperationStatus;
  stateFrom: string | null;
  stateTo: string | null;
  resultCode: string | null;
  durationMs: number | null;
  txHash: string | null;
  responseStatus: number | null;
  responsePayload: string | null;
  createdAt: string;
  updatedAt: string;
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
    fee_uba TEXT NOT NULL DEFAULT '0',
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
    voting_round_id TEXT,
    request_bytes TEXT,
    submission_tx_hash TEXT,
    submitted_at TEXT,
    submission_block_timestamp TEXT,
    status TEXT NOT NULL,
    proof_payload_hash TEXT,
    proof_payload TEXT,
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

  CREATE TABLE IF NOT EXISTS operations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    operation_key TEXT NOT NULL UNIQUE,
    operation_id TEXT NOT NULL UNIQUE,
    operation TEXT NOT NULL,
    incident_id INTEGER REFERENCES incidents(id) ON DELETE CASCADE,
    status TEXT NOT NULL,
    state_from TEXT,
    state_to TEXT,
    result_code TEXT,
    duration_ms INTEGER,
    tx_hash TEXT,
    response_status INTEGER,
    response_payload TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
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

function nullableInteger(value: unknown): number | null {
  return value === null ? null : integer(value);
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
    if (filename !== ":memory:" && filename !== "") {
      mkdirSync(dirname(resolve(filename)), { recursive: true });
    }
    this.database = new DatabaseSync(filename);
    this.database.exec(SCHEMA);
    this.ensureIncidentColumns();
    this.ensureProofRequestColumns();
    this.ensureOperationColumns();
  }

  close(): void {
    this.database.close();
  }

  createIncident(input: CreateIncidentInput): IncidentRecord {
    this.database.prepare(`
      INSERT INTO incidents (
        chain_id, asset_manager_address, redemption_request_id, agent_vault, redeemer,
        underlying_address, payment_reference, value_uba, fee_uba, first_underlying_block,
        last_underlying_block, last_underlying_timestamp, status, source_tx_hash
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      input.chainId,
      input.assetManagerAddress,
      input.redemptionRequestId.toString(),
      input.agentVault,
      input.redeemer,
      input.underlyingAddress,
      input.paymentReference,
      input.valueUBA.toString(),
      input.feeUBA.toString(),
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
      feeUBA: bigintText(record.fee_uba),
      firstUnderlyingBlock: bigintText(record.first_underlying_block),
      lastUnderlyingBlock: bigintText(record.last_underlying_block),
      lastUnderlyingTimestamp: bigintText(record.last_underlying_timestamp),
      status: text(record.status) as IncidentStatus,
      sourceTxHash: nullableText(record.source_tx_hash),
      createdAt: text(record.created_at),
      updatedAt: text(record.updated_at),
    };
  }

  listIncidents(): IncidentRecord[] {
    return this.database.prepare("SELECT id FROM incidents ORDER BY id DESC").all()
      .map((result) => this.getIncidentById(integer(row(result).id)));
  }

  updateIncidentStatus(id: number, status: IncidentStatus): IncidentRecord {
    this.getIncidentById(id);
    this.database.prepare(`
      UPDATE incidents
      SET status = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(status, id);
    return this.getIncidentById(id);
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
        incident_id, attestation_type, request_payload_hash, request_id, voting_round_id,
        request_bytes, submission_tx_hash, submitted_at, submission_block_timestamp,
        status, proof_payload_hash, proof_payload
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      RETURNING *
    `).get(
      input.incidentId,
      input.attestationType,
      input.requestPayloadHash,
      input.requestId ?? null,
      input.votingRoundId === undefined || input.votingRoundId === null ? null : input.votingRoundId.toString(),
      input.requestBytes ?? null,
      input.submissionTxHash ?? null,
      input.submittedAt ?? null,
      input.submissionBlockTimestamp === undefined || input.submissionBlockTimestamp === null
        ? null
        : input.submissionBlockTimestamp.toString(),
      input.status,
      input.proofPayloadHash ?? null,
      input.proofPayload ?? null,
    );
    return this.proofRequestFromRow(result);
  }

  getProofRequestById(id: number): ProofRequestRecord {
    const result = this.database.prepare("SELECT * FROM proof_requests WHERE id = ?").get(id);
    if (!result) {
      throw new Error(`Proof request ${id} not found`);
    }
    return this.proofRequestFromRow(result);
  }

  updateProofRequest(
    id: number,
    patch: Partial<Pick<ProofRequestRecord, "requestId" | "votingRoundId" | "requestBytes" | "submissionTxHash" | "submittedAt" | "submissionBlockTimestamp" | "status" | "proofPayloadHash" | "proofPayload">>,
  ): ProofRequestRecord {
    const current = this.getProofRequestById(id);
    const next = {
      requestId: patch.requestId === undefined ? current.requestId : patch.requestId,
      votingRoundId: patch.votingRoundId === undefined ? current.votingRoundId : patch.votingRoundId,
      requestBytes: patch.requestBytes === undefined ? current.requestBytes : patch.requestBytes,
      submissionTxHash: patch.submissionTxHash === undefined ? current.submissionTxHash : patch.submissionTxHash,
      submittedAt: patch.submittedAt === undefined ? current.submittedAt : patch.submittedAt,
      submissionBlockTimestamp: patch.submissionBlockTimestamp === undefined
        ? current.submissionBlockTimestamp
        : patch.submissionBlockTimestamp,
      status: patch.status === undefined ? current.status : patch.status,
      proofPayloadHash: patch.proofPayloadHash === undefined ? current.proofPayloadHash : patch.proofPayloadHash,
      proofPayload: patch.proofPayload === undefined ? current.proofPayload : patch.proofPayload,
    };
    this.database.prepare(`
      UPDATE proof_requests
      SET request_id = ?, voting_round_id = ?, request_bytes = ?, submission_tx_hash = ?,
          submitted_at = ?, submission_block_timestamp = ?, status = ?,
          proof_payload_hash = ?, proof_payload = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      next.requestId,
      next.votingRoundId === null ? null : next.votingRoundId.toString(),
      next.requestBytes,
      next.submissionTxHash,
      next.submittedAt,
      next.submissionBlockTimestamp === null ? null : next.submissionBlockTimestamp.toString(),
      next.status,
      next.proofPayloadHash,
      next.proofPayload,
      id,
    );
    return this.getProofRequestById(id);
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

  updateExecution(
    id: number,
    patch: Partial<Pick<ExecutionRecord, "txHash" | "status" | "failureCode" | "submittedAt" | "confirmedAt">>,
  ): ExecutionRecord {
    const current = this.executionById(id);
    const next = {
      txHash: patch.txHash === undefined ? current.txHash : patch.txHash,
      status: patch.status === undefined ? current.status : patch.status,
      failureCode: patch.failureCode === undefined ? current.failureCode : patch.failureCode,
      submittedAt: patch.submittedAt === undefined ? current.submittedAt : patch.submittedAt,
      confirmedAt: patch.confirmedAt === undefined ? current.confirmedAt : patch.confirmedAt,
    };
    this.database.prepare(`
      UPDATE executions
      SET tx_hash = ?, status = ?, failure_code = ?, submitted_at = ?, confirmed_at = ?
      WHERE id = ?
    `).run(
      next.txHash,
      next.status,
      next.failureCode,
      next.submittedAt,
      next.confirmedAt,
      id,
    );
    return this.executionById(id);
  }

  listExecutions(incidentId: number): ExecutionRecord[] {
    return this.database.prepare(
      "SELECT * FROM executions WHERE incident_id = ? ORDER BY id",
    ).all(incidentId).map((result) => this.executionFromRow(result));
  }

  reserveOperation(input: CreateOperationInput): { created: boolean; operation: OperationRecord } {
    try {
      this.database.prepare(`
        INSERT INTO operations (operation_key, operation_id, operation, incident_id, status, state_from)
        VALUES (?, ?, ?, ?, 'IN_PROGRESS', ?)
      `).run(
        input.operationKey,
        input.operationId,
        input.operation,
        input.incidentId ?? null,
        input.stateFrom ?? null,
      );
      const operation = this.getOperationByKey(input.operationKey);
      if (!operation) {
        throw new Error(`Operation ${input.operationKey} was not persisted`);
      }
      return { created: true, operation };
    } catch (error) {
      const existing = this.getOperationByKey(input.operationKey);
      if (existing) {
        return { created: false, operation: existing };
      }
      throw error;
    }
  }

  getOperationByKey(operationKey: string): OperationRecord | null {
    const result = this.database.prepare("SELECT * FROM operations WHERE operation_key = ?").get(operationKey);
    return result ? this.operationFromRow(result) : null;
  }

  completeOperation(
    operationKey: string,
    patch: Pick<OperationRecord, "status" | "stateTo" | "resultCode" | "durationMs" | "txHash" | "responseStatus" | "responsePayload">,
  ): OperationRecord {
    this.getOperationOrThrow(operationKey);
    this.database.prepare(`
      UPDATE operations
      SET status = ?, state_to = ?, result_code = ?, duration_ms = ?, tx_hash = ?,
          response_status = ?, response_payload = ?, updated_at = CURRENT_TIMESTAMP
      WHERE operation_key = ?
    `).run(
      patch.status,
      patch.stateTo,
      patch.resultCode,
      patch.durationMs,
      patch.txHash,
      patch.responseStatus,
      patch.responsePayload,
      operationKey,
    );
    return this.getOperationOrThrow(operationKey);
  }

  listOperations(incidentId: number): OperationRecord[] {
    return this.database.prepare(
      "SELECT * FROM operations WHERE incident_id = ? ORDER BY id",
    ).all(incidentId).map((result) => this.operationFromRow(result));
  }

  private executionById(id: number): ExecutionRecord {
    const result = this.database.prepare("SELECT * FROM executions WHERE id = ?").get(id);
    if (!result) {
      throw new Error(`Execution ${id} not found`);
    }
    return this.executionFromRow(result);
  }

  private getOperationOrThrow(operationKey: string): OperationRecord {
    const operation = this.getOperationByKey(operationKey);
    if (!operation) {
      throw new Error(`Operation ${operationKey} not found`);
    }
    return operation;
  }

  private operationFromRow(value: unknown): OperationRecord {
    const record = row(value);
    return {
      id: integer(record.id),
      operationKey: text(record.operation_key),
      operationId: text(record.operation_id),
      operation: text(record.operation),
      incidentId: nullableInteger(record.incident_id),
      status: text(record.status) as OperationStatus,
      stateFrom: nullableText(record.state_from),
      stateTo: nullableText(record.state_to),
      resultCode: nullableText(record.result_code),
      durationMs: nullableInteger(record.duration_ms),
      txHash: nullableText(record.tx_hash),
      responseStatus: nullableInteger(record.response_status),
      responsePayload: nullableText(record.response_payload),
      createdAt: text(record.created_at),
      updatedAt: text(record.updated_at),
    };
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
      votingRoundId: record.voting_round_id === null ? null : bigintText(record.voting_round_id),
      requestBytes: nullableText(record.request_bytes),
      submissionTxHash: nullableText(record.submission_tx_hash),
      submittedAt: nullableText(record.submitted_at),
      submissionBlockTimestamp: record.submission_block_timestamp === null
        ? null
        : bigintText(record.submission_block_timestamp),
      status: text(record.status) as ProofRequestStatus,
      proofPayloadHash: nullableText(record.proof_payload_hash),
      proofPayload: nullableText(record.proof_payload),
      createdAt: text(record.created_at),
      updatedAt: text(record.updated_at),
    };
  }

  private ensureProofRequestColumns(): void {
    const columns = this.database.prepare("PRAGMA table_info(proof_requests)").all();
    const names = new Set(columns.map((value) => String(row(value).name)));
    const migrations: Array<[string, string]> = [
      ["voting_round_id", "TEXT"],
      ["request_bytes", "TEXT"],
      ["submission_tx_hash", "TEXT"],
      ["submitted_at", "TEXT"],
      ["submission_block_timestamp", "TEXT"],
      ["proof_payload", "TEXT"],
    ];
    for (const [name, type] of migrations) {
      if (!names.has(name)) {
        this.database.exec(`ALTER TABLE proof_requests ADD COLUMN ${name} ${type}`);
      }
    }
  }

  private ensureIncidentColumns(): void {
    const columns = this.database.prepare("PRAGMA table_info(incidents)").all();
    const names = new Set(columns.map((value) => String(row(value).name)));
    if (!names.has("fee_uba")) {
      this.database.exec("ALTER TABLE incidents ADD COLUMN fee_uba TEXT NOT NULL DEFAULT '0'");
    }
  }

  private ensureOperationColumns(): void {
    const columns = this.database.prepare("PRAGMA table_info(operations)").all();
    const names = new Set(columns.map((value) => String(row(value).name)));
    const migrations: Array<[string, string]> = [
      ["state_from", "TEXT"],
      ["state_to", "TEXT"],
    ];
    for (const [name, type] of migrations) {
      if (!names.has(name)) {
        this.database.exec(`ALTER TABLE operations ADD COLUMN ${name} ${type}`);
      }
    }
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
