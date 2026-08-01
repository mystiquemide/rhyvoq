import { createHash, randomUUID } from "node:crypto";
import Fastify, { type FastifyInstance, type FastifyReply } from "fastify";
import type { Address, Hex } from "viem";
import { loadConfig, providerConfiguration, type AppConfig } from "./config.js";
import { redemptionPaymentAmount } from "./domain/redemption-amount.js";
import { hashXrplAddress } from "./domain/xrpl-address.js";
import type { RedemptionIngestor } from "./ingestion/redemption-ingestor.js";
import { classifyRedemptionDeadline } from "./domain/deadlines.js";
import type { RedemptionRequestState } from "./protocol/asset-manager-reader.js";
import type { FdcRequestProvider, ReferencedPaymentNonexistenceRequestBody } from "./providers/fdc.js";
import {
  parseReferencedPaymentNonexistencePayload,
} from "./providers/fdc-proof.js";
import type { FdcSubmissionProvider } from "./providers/fdc-submit.js";
import { findMatchingXrplPayment, type PaymentMatchInput } from "./providers/xrpl-matcher.js";
import type { XrplPaymentProvider } from "./providers/xrpl.js";
import { ExecutionService, type ExecutionContext } from "./services/execution.js";
import { ExecutionLock } from "./services/execution-lock.js";
import { ProofStatePoller } from "./services/proof-poller.js";
import {
  RhyvoqDatabase,
  type IncidentRecord,
  type ProofRequestRecord,
} from "./storage/database.js";

export interface AssetManagerStateReader {
  getRedemptionRequestState(requestId: bigint): Promise<RedemptionRequestState>;
}

export interface StructuredOperationLogEntry {
  operationId: string;
  operation: string;
  incidentId: number | null;
  stateFrom: string | null;
  stateTo: string | null;
  durationMs: number | null;
  resultCode: string | null;
  txHash: string | null;
  statusCode: number | null;
}

export interface AppDependencies {
  database?: RhyvoqDatabase;
  closeDatabase?: boolean;
  paymentProvider?: XrplPaymentProvider;
  fdcRequestProvider?: FdcRequestProvider;
  fdcSubmissionProvider?: FdcSubmissionProvider;
  proofPoller?: ProofStatePoller;
  redemptionIngestor?: RedemptionIngestor;
  assetManagerReader?: AssetManagerStateReader;
  executionService?: Pick<ExecutionService, "prepare" | "execute">;
  executionLock?: ExecutionLock;
  operationLogger?: (entry: StructuredOperationLogEntry) => void;
}

interface RouteBody {
  [key: string]: unknown;
}

function objectBody(value: unknown): RouteBody {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  return value as RouteBody;
}

function readField(value: unknown, field: string): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  return (value as Record<string, unknown>)[field];
}

function stringField(value: unknown, field: string, fallback?: string): string {
  if (value === undefined && fallback !== undefined) {
    return fallback;
  }
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`${field} must be a non-empty string`);
  }
  return value;
}

function bigintField(value: unknown, field: string, fallback?: bigint): bigint {
  if (value === undefined && fallback !== undefined) {
    return fallback;
  }
  if (typeof value !== "string" && typeof value !== "number" && typeof value !== "bigint") {
    throw new Error(`${field} must be an integer`);
  }
  try {
    const parsed = BigInt(value);
    if (parsed < 0n) {
      throw new Error();
    }
    return parsed;
  } catch {
    throw new Error(`${field} must be a non-negative integer`);
  }
}

function safeLedgerIndex(value: bigint, field: string): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error(`${field} is outside the XRPL ledger index range`);
  }
  return Number(value);
}

function bytes32Field(value: unknown, field: string, fallback?: Hex): Hex {
  const parsed = stringField(value, field, fallback);
  if (!/^0x[0-9a-fA-F]{64}$/.test(parsed)) {
    throw new Error(`${field} must be exactly 32 bytes`);
  }
  return parsed as Hex;
}

function serialize(value: unknown): unknown {
  if (typeof value === "bigint") {
    return value.toString();
  }
  if (Array.isArray(value)) {
    return value.map(serialize);
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, nested]) => [key, serialize(nested)]),
    );
  }
  return value;
}

function hashPayload(value: unknown): string {
  return `0x${createHash("sha256").update(JSON.stringify(serialize(value)) ?? "null").digest("hex")}`;
}

function operationId(): string {
  return randomUUID();
}

function incidentId(params: { id: string }): number {
  const parsed = Number(params.id);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error("Incident ID must be a positive integer");
  }
  return parsed;
}

function sendError(reply: FastifyReply, statusCode: number, code: string, error: unknown): FastifyReply {
  return reply.code(statusCode).send({
    error: code,
    message: error instanceof Error ? error.message : String(error),
  });
}

function activeExecutionStatus(status: string | undefined): ExecutionContext["executionStatus"] {
  if (status === "PENDING") return "SUBMITTED";
  if (status === "CONFIRMED") return "CONFIRMED";
  return "NOT_STARTED";
}

function paymentInput(incident: IncidentRecord, body: RouteBody): PaymentMatchInput {
  const min = bigintField(body.ledgerIndexMin, "ledgerIndexMin", incident.firstUnderlyingBlock);
  const max = bigintField(body.ledgerIndexMax, "ledgerIndexMax", incident.lastUnderlyingBlock);
  if (min !== incident.firstUnderlyingBlock || max !== incident.lastUnderlyingBlock) {
    throw new Error("ledger range does not match the persisted redemption window");
  }
  const expectedAmount = redemptionPaymentAmount(incident.valueUBA, incident.feeUBA);
  const suppliedAmount = body.expectedAmountDrops === undefined
    ? expectedAmount
    : bigintField(body.expectedAmountDrops, "expectedAmountDrops");
  if (suppliedAmount !== expectedAmount) {
    throw new Error("expectedAmountDrops does not match the persisted redemption value minus fee");
  }
  const destination = stringField(body.destination, "destination", incident.underlyingAddress);
  if (destination !== incident.underlyingAddress) {
    throw new Error("destination does not match the persisted redemption incident");
  }
  const expectedReference = bytes32Field(
    body.expectedPaymentReference,
    "expectedPaymentReference",
    incident.paymentReference as Hex,
  );
  if (expectedReference.toLowerCase() !== incident.paymentReference.toLowerCase()) {
    throw new Error("expectedPaymentReference does not match the persisted redemption incident");
  }
  return {
    destination,
    ledgerIndexMin: safeLedgerIndex(min, "ledgerIndexMin"),
    ledgerIndexMax: safeLedgerIndex(max, "ledgerIndexMax"),
    expectedAmountDrops: expectedAmount,
    expectedPaymentReference: expectedReference,
  };
}

function proofRequestBody(incident: IncidentRecord, body: RouteBody): ReferencedPaymentNonexistenceRequestBody {
  const minimalBlockNumber = bigintField(body.minimalBlockNumber, "minimalBlockNumber", incident.firstUnderlyingBlock);
  const deadlineBlockNumber = bigintField(body.deadlineBlockNumber, "deadlineBlockNumber", incident.lastUnderlyingBlock);
  const deadlineTimestamp = bigintField(body.deadlineTimestamp, "deadlineTimestamp", incident.lastUnderlyingTimestamp);
  if (
    minimalBlockNumber !== incident.firstUnderlyingBlock
    || deadlineBlockNumber !== incident.lastUnderlyingBlock
    || deadlineTimestamp !== incident.lastUnderlyingTimestamp
  ) {
    throw new Error("FDC deadline fields do not match the persisted redemption window");
  }
  const destinationAddressHash = hashXrplAddress(incident.underlyingAddress);
  if (body.destinationAddressHash !== undefined) {
    const suppliedDestinationAddressHash = bytes32Field(body.destinationAddressHash, "destinationAddressHash");
    if (suppliedDestinationAddressHash.toLowerCase() !== destinationAddressHash.toLowerCase()) {
      throw new Error("destinationAddressHash does not match the persisted redemption address");
    }
  }
  const amount = redemptionPaymentAmount(incident.valueUBA, incident.feeUBA);
  if (body.amount !== undefined && bigintField(body.amount, "amount") !== amount) {
    throw new Error("amount does not match the persisted redemption value minus fee");
  }
  const standardPaymentReference = bytes32Field(
    body.standardPaymentReference,
    "standardPaymentReference",
    incident.paymentReference as Hex,
  );
  if (standardPaymentReference.toLowerCase() !== incident.paymentReference.toLowerCase()) {
    throw new Error("standardPaymentReference does not match the persisted redemption incident");
  }
  return {
    minimalBlockNumber,
    deadlineBlockNumber,
    deadlineTimestamp,
    destinationAddressHash,
    amount,
    standardPaymentReference,
    checkSourceAddresses: false,
    sourceAddressesRoot: `0x${"00".repeat(32)}`,
  };
}

function executionContext(
  incident: IncidentRecord,
  proofRequest: ProofRequestRecord,
  readerState: RedemptionRequestState,
  executionStatus: ExecutionContext["executionStatus"],
): ExecutionContext {
  if (!proofRequest.proofPayload) {
    throw new Error("Proof payload is not confirmed");
  }
  const proof = parseReferencedPaymentNonexistencePayload(proofRequest.proofPayload);
  const requestBody = proof.data.requestBody;
  const expectedAmount = redemptionPaymentAmount(incident.valueUBA, incident.feeUBA);
  const expectedDestinationAddressHash = hashXrplAddress(incident.underlyingAddress);
  if (
    requestBody.amount !== expectedAmount
    || requestBody.minimalBlockNumber !== incident.firstUnderlyingBlock
    || requestBody.deadlineBlockNumber !== incident.lastUnderlyingBlock
    || requestBody.deadlineTimestamp !== incident.lastUnderlyingTimestamp
    || requestBody.standardPaymentReference.toLowerCase() !== incident.paymentReference.toLowerCase()
    || requestBody.destinationAddressHash.toLowerCase() !== expectedDestinationAddressHash.toLowerCase()
  ) {
    throw new Error("FDC proof does not match the persisted redemption incident");
  }
  return {
    chainId: incident.chainId,
    assetManager: incident.assetManagerAddress as Address,
    requestId: incident.redemptionRequestId,
    requestState: readerState,
    proof,
    expectedPayment: {
      minimalBlockNumber: requestBody.minimalBlockNumber,
      deadlineBlockNumber: requestBody.deadlineBlockNumber,
      deadlineTimestamp: requestBody.deadlineTimestamp,
      destinationAddressHash: requestBody.destinationAddressHash,
      amount: requestBody.amount,
      standardPaymentReference: requestBody.standardPaymentReference,
    },
    executionStatus,
  };
}

function defaultFixtureBody(body: RouteBody) {
  return {
    chainId: 114,
    assetManagerAddress: "0xc1Ca88b937d0b528842F95d5731ffB586f4fbDFA",
    redemptionRequestId: bigintField(body.redemptionRequestId, "redemptionRequestId", 1n),
    agentVault: stringField(body.agentVault, "agentVault", "0x1111111111111111111111111111111111111111"),
    redeemer: stringField(body.redeemer, "redeemer", "0x2222222222222222222222222222222222222222"),
    underlyingAddress: stringField(body.underlyingAddress, "underlyingAddress", "rFixtureXrpAddress"),
    paymentReference: bytes32Field(
      body.paymentReference,
      "paymentReference",
      `0x${"44".repeat(32)}` as Hex,
    ),
    valueUBA: bigintField(body.valueUBA, "valueUBA", 1_000_000n),
    feeUBA: bigintField(body.feeUBA, "feeUBA", 0n),
    firstUnderlyingBlock: bigintField(body.firstUnderlyingBlock, "firstUnderlyingBlock", 100n),
    lastUnderlyingBlock: bigintField(body.lastUnderlyingBlock, "lastUnderlyingBlock", 200n),
    lastUnderlyingTimestamp: bigintField(body.lastUnderlyingTimestamp, "lastUnderlyingTimestamp", 1_700_000_100n),
    status: "DISCOVERED" as const,
    sourceTxHash: typeof body.sourceTxHash === "string" ? body.sourceTxHash : null,
  };
}

export function buildApp(
  config: AppConfig = loadConfig(),
  dependencies: AppDependencies = {},
): FastifyInstance {
  const app = Fastify({ logger: false });
  const database = dependencies.database ?? new RhyvoqDatabase(config.DATABASE_PATH);
  const ownsDatabase = dependencies.closeDatabase ?? dependencies.database === undefined;
  const executionLock = dependencies.executionLock ?? new ExecutionLock();
  interface OperationRequestState {
    operationKey: string;
    operationId: string;
    startedAt: number;
    replayed: boolean;
  }
  const operationStates = new WeakMap<object, OperationRequestState>();
  const operationLogger = dependencies.operationLogger ?? ((entry: StructuredOperationLogEntry) => {
    if (config.LOG_OPERATIONS) {
      console.log(JSON.stringify(entry));
    }
  });

  app.addHook("onRequest", async (request, reply) => {
    if (request.method !== "POST") {
      return;
    }
    const route = request.routeOptions.url ?? request.url.split("?")[0];
    const params = request.params as { id?: string };
    const parsedIncidentId = params.id === undefined ? null : Number(params.id);
    const incidentId = typeof parsedIncidentId === "number"
      && Number.isSafeInteger(parsedIncidentId) && parsedIncidentId > 0
      ? parsedIncidentId
      : null;
    const header = request.headers["idempotency-key"];
    const providedKey = Array.isArray(header) ? header[0] : header;
    const requestKey = providedKey ?? randomUUID();
    const operationKey = `${route}:${incidentId ?? "none"}:${requestKey}`;
    let storedIncidentId: number | null = null;
    let stateFrom: string | null = null;
    if (incidentId !== null) {
      try {
        const incident = database.getIncidentById(incidentId);
        storedIncidentId = incident.id;
        stateFrom = incident.status;
      } catch {
        // Let the route return its normal not-found response without violating the operations FK.
      }
    }
    const reservation = database.reserveOperation({
      operationKey,
      operationId: randomUUID(),
      operation: route,
      incidentId: storedIncidentId,
      stateFrom,
    });
    const state: OperationRequestState = {
      operationKey,
      operationId: reservation.operation.operationId,
      startedAt: Date.now(),
      replayed: !reservation.created,
    };
    operationStates.set(request, state);

    if (!reservation.created) {
      if (reservation.operation.responsePayload !== null) {
        reply.code(reservation.operation.responseStatus ?? 200);
        reply.type("application/json");
        return reply.send(reservation.operation.responsePayload);
      }
      return reply.code(409).send({
        error: "OPERATION_IN_PROGRESS",
        operationId: reservation.operation.operationId,
      });
    }
  });

  app.addHook("onSend", async (request, reply, payload) => {
    const state = operationStates.get(request);
    if (!state || state.replayed) {
      return payload;
    }
    let responsePayload = typeof payload === "string"
      ? payload
      : Buffer.isBuffer(payload) ? payload.toString("utf8") : JSON.stringify(payload);
    let parsed: Record<string, unknown> = {};
    let parsedObject = false;
    try {
      const value = JSON.parse(responsePayload ?? "{}");
      if (value && typeof value === "object" && !Array.isArray(value)) {
        parsed = value as Record<string, unknown>;
        parsedObject = true;
      }
    } catch {
      parsed = {};
    }
    if (parsedObject && parsed.operationId === undefined) {
      parsed.operationId = state.operationId;
      responsePayload = JSON.stringify(parsed);
    }
    const result = parsed.error ? String(parsed.error) : reply.statusCode >= 400 ? "HTTP_ERROR" : "OK";
    const nestedResult = readField(parsed, "result");
    const nestedExecution = readField(parsed, "execution");
    const nestedSubmission = readField(parsed, "submission");
    const txHashValue = readField(nestedResult, "txHash")
      ?? readField(nestedExecution, "txHash")
      ?? readField(nestedSubmission, "txHash");
    const txHash = typeof txHashValue === "string" ? txHashValue : null;
    const stateValue = readField(readField(parsed, "incident"), "status");
    const stateTo = stateValue === undefined || stateValue === null ? null : String(stateValue);
    const completed = database.completeOperation(state.operationKey, {
      status: reply.statusCode >= 400 ? "FAILED" : "COMPLETED",
      stateTo,
      resultCode: result,
      durationMs: Date.now() - state.startedAt,
      txHash,
      responseStatus: reply.statusCode,
      responsePayload: responsePayload ?? "null",
    });
    operationLogger({
      operationId: completed.operationId,
      operation: completed.operation,
      incidentId: completed.incidentId,
      stateFrom: completed.stateFrom,
      stateTo: completed.stateTo,
      durationMs: completed.durationMs,
      resultCode: completed.resultCode,
      txHash: completed.txHash,
      statusCode: completed.responseStatus,
    });
    return parsedObject && responsePayload !== payload ? responsePayload : payload;
  });

  app.addHook("onClose", async () => {
    if (ownsDatabase) {
      database.close();
    }
  });

  app.get("/health", async () => ({
    status: "ok",
    service: "rhyvoq-backend",
    version: "0.1.0",
    network: {
      name: config.NETWORK_NAME,
      chainId: config.CHAIN_ID,
    },
    executionMode: config.EXECUTION_MODE,
    providers: providerConfiguration(config),
  }));

  app.get("/incidents", async () => serialize({
    incidents: database.listIncidents(),
    count: database.listIncidents().length,
  }));

  app.post<{ Body: unknown }>("/ingest", async (request, reply) => {
    const id = operationStates.get(request)?.operationId ?? operationId();
    try {
      if (!dependencies.redemptionIngestor) {
        return sendError(reply, 503, "INGESTION_UNAVAILABLE", "Coston2 RPC and the Asset Manager reader are required");
      }
      const body = objectBody(request.body);
      const fromBlock = bigintField(body.fromBlock, "fromBlock");
      const toBlock = bigintField(body.toBlock, "toBlock");
      const currentUnderlyingBlock = bigintField(body.currentUnderlyingBlock, "currentUnderlyingBlock", toBlock);
      const currentUnderlyingTimestamp = bigintField(body.currentUnderlyingTimestamp, "currentUnderlyingTimestamp");
      const result = await dependencies.redemptionIngestor.ingest(fromBlock, toBlock);
      const classifiedIncidents = result.incidents.map((incident) => {
        if (!(["DISCOVERED", "PAYMENT_WINDOW_OPEN", "ELIGIBLE_FOR_PROOF"] as string[]).includes(incident.status)) {
          return incident;
        }
        const deadline = classifyRedemptionDeadline({
          firstUnderlyingBlock: incident.firstUnderlyingBlock,
          lastUnderlyingBlock: incident.lastUnderlyingBlock,
          lastUnderlyingTimestamp: incident.lastUnderlyingTimestamp,
          currentUnderlyingBlock,
          currentUnderlyingTimestamp,
        });
        return database.updateIncidentStatus(incident.id, deadline.status);
      });
      return serialize({
        operationId: id,
        created: result.created,
        skipped: result.skipped,
        incidents: classifiedIncidents,
      });
    } catch (error) {
      return sendError(reply, 400, "INGESTION_FAILED", error);
    }
  });

  app.get<{ Params: { id: string } }>("/incidents/:id", async (request, reply) => {
    try {
      const id = incidentId(request.params);
      const incident = database.getIncidentById(id);
      return serialize({
        incident,
        paymentChecks: database.listPaymentChecks(id),
        proofRequests: database.listProofRequests(id),
        executions: database.listExecutions(id),
        operations: database.listOperations(id),
      });
    } catch (error) {
      return sendError(reply, 404, "INCIDENT_NOT_FOUND", error);
    }
  });

  app.get<{ Params: { id: string } }>("/incidents/:id/evidence", async (request, reply) => {
    try {
      const id = incidentId(request.params);
      const incident = database.getIncidentById(id);
      const paymentChecks = database.listPaymentChecks(id);
      const proofRequests = database.listProofRequests(id).map((proofRequest) => {
        const { proofPayload: _proofPayload, ...metadata } = proofRequest;
        return metadata;
      });
      const executions = database.listExecutions(id);
      const events: Array<{ name: string; transactionHash: string | null; evidence: string }> = [
        {
          name: "RedemptionRequested",
          transactionHash: incident.sourceTxHash,
          evidence: incident.sourceTxHash ? "source_transaction_recorded" : "source_transaction_missing",
        },
      ];
      const confirmedExecution = executions.find((execution) => execution.status === "CONFIRMED" && execution.txHash !== null);
      if (confirmedExecution?.txHash) {
        events.push({
          name: "RedemptionDefault",
          transactionHash: confirmedExecution.txHash,
          evidence: "redemption_default_event_verified",
        });
      }
      return serialize({
        evidenceVersion: "1",
        generatedAt: new Date().toISOString(),
        protocol: {
          chainId: incident.chainId,
          assetManager: incident.assetManagerAddress,
        },
        incident,
        events,
        paymentChecks,
        proofRequests,
        executions,
        operations: database.listOperations(id),
      });
    } catch (error) {
      return sendError(reply, 404, "EVIDENCE_NOT_FOUND", error);
    }
  });

  app.post<{ Body: unknown }>("/fixtures/redemption", async (request, reply) => {
    const id = operationStates.get(request)?.operationId ?? operationId();
    try {
      const incident = database.createIncident(defaultFixtureBody(objectBody(request.body)));
      return reply.code(201).send(serialize({ operationId: id, fixture: true, incident }));
    } catch (error) {
      return sendError(reply, 409, "FIXTURE_REJECTED", error);
    }
  });

  app.post<{ Params: { id: string }; Body: unknown }>("/incidents/:id/payment-check", async (request, reply) => {
    const id = operationStates.get(request)?.operationId ?? operationId();
    try {
      const incident = database.getIncidentById(incidentId(request.params));
      if (!dependencies.paymentProvider) {
        return sendError(reply, 503, "XRPL_PROVIDER_UNAVAILABLE", "XRPL payment provider is not configured");
      }
      const input = paymentInput(incident, objectBody(request.body));
      const result = await findMatchingXrplPayment(dependencies.paymentProvider, input);
      const check = database.createPaymentCheck({
        incidentId: incident.id,
        provider: "xrpl",
        matched: result.status === "MATCHED",
        transactionHash: result.payment?.hash ?? null,
        rawReference: result.payment?.memos[0]?.memoData ?? null,
        errorCode: result.status === "MATCHED" ? null : result.status,
      });
      const nextIncident = database.updateIncidentStatus(
        incident.id,
        result.status === "MATCHED" ? "PAYMENT_FOUND" : "PAYMENT_CHECK_FAILED",
      );
      return serialize({ operationId: id, result, check, incident: nextIncident });
    } catch (error) {
      return sendError(reply, 400, "PAYMENT_CHECK_FAILED", error);
    }
  });

  app.post<{ Params: { id: string }; Body: unknown }>("/incidents/:id/proof-request", async (request, reply) => {
    const id = operationStates.get(request)?.operationId ?? operationId();
    try {
      const incident = database.getIncidentById(incidentId(request.params));
      if (!dependencies.fdcRequestProvider) {
        return sendError(reply, 503, "FDC_PROVIDER_UNAVAILABLE", "FDC request provider is not configured");
      }
      const body = objectBody(request.body);
      const requestBody = proofRequestBody(incident, body);
      const prepared = await dependencies.fdcRequestProvider.prepareReferencedPaymentNonexistence(requestBody);
      const proofRequest = database.createProofRequest({
        incidentId: incident.id,
        attestationType: prepared.attestationType,
        requestPayloadHash: hashPayload(requestBody),
        requestId: typeof body.requestId === "string" ? body.requestId : null,
        votingRoundId: body.votingRoundId === undefined ? null : bigintField(body.votingRoundId, "votingRoundId"),
        requestBytes: prepared.abiEncodedRequest,
        status: "PENDING",
      });
      const nextIncident = database.updateIncidentStatus(incident.id, "PROOF_REQUESTED");
      return reply.code(201).send(serialize({ operationId: id, proofRequest, incident: nextIncident }));
    } catch (error) {
      return sendError(reply, 400, "PROOF_REQUEST_REJECTED", error);
    }
  });

  app.post<{ Params: { id: string }; Body: unknown }>("/incidents/:id/proof-submit", async (request, reply) => {
    const id = operationStates.get(request)?.operationId ?? operationId();
    try {
      const incident = database.getIncidentById(incidentId(request.params));
      if (!dependencies.fdcSubmissionProvider) {
        return sendError(reply, 503, "FDC_SUBMISSION_UNAVAILABLE", "Coston2 FDC submission is not configured");
      }
      const body = objectBody(request.body);
      const proofRequestId = Number(body.proofRequestId);
      if (!Number.isSafeInteger(proofRequestId) || proofRequestId < 1) {
        throw new Error("proofRequestId must be a positive integer");
      }
      const proofRequest = database.getProofRequestById(proofRequestId);
      if (proofRequest.incidentId !== incident.id) {
        throw new Error("Proof request does not belong to the incident");
      }
      if (proofRequest.submissionTxHash) {
        return serialize({
          operationId: id,
          submission: {
            status: "SUBMITTED",
            txHash: proofRequest.submissionTxHash,
            blockTimestamp: proofRequest.submissionBlockTimestamp,
            votingRoundId: proofRequest.votingRoundId,
          },
          proofRequest,
          incident,
          replayed: true,
        });
      }
      if (!proofRequest.requestBytes) {
        throw new Error("Proof request has no ABI-encoded request bytes");
      }
      const submission = await dependencies.fdcSubmissionProvider.submit(proofRequest.requestBytes as Hex);
      const updatedProofRequest = database.updateProofRequest(proofRequest.id, {
        votingRoundId: submission.votingRoundId,
        submissionTxHash: submission.txHash,
        submittedAt: new Date().toISOString(),
        submissionBlockTimestamp: submission.blockTimestamp,
      });
      const nextIncident = database.updateIncidentStatus(incident.id, "PROOF_REQUESTED");
      return serialize({
        operationId: id,
        submission,
        proofRequest: updatedProofRequest,
        incident: nextIncident,
      });
    } catch (error) {
      return sendError(reply, 400, "FDC_SUBMISSION_FAILED", error);
    }
  });

  app.get<{ Params: { id: string }; Querystring: { poll?: string; proofRequestId?: string } }>("/incidents/:id/proof", async (request, reply) => {
    try {
      const id = incidentId(request.params);
      database.getIncidentById(id);
      let requests = database.listProofRequests(id);
      if (request.query.poll === "true" && dependencies.proofPoller && requests.length > 0) {
        const selected = request.query.proofRequestId
          ? Number(request.query.proofRequestId)
          : requests.at(-1)?.id;
        if (selected !== undefined) {
          const selectedRequest = database.getProofRequestById(selected);
          if (selectedRequest.incidentId !== id) {
            throw new Error("Proof request does not belong to the incident");
          }
          await dependencies.proofPoller.poll(selected);
          const current = database.getProofRequestById(selected);
          database.updateIncidentStatus(
            id,
            current.status === "CONFIRMED"
              ? "PROOF_CONFIRMED"
              : current.status === "FAILED" ? "PROOF_FAILED" : "PROOF_REQUESTED",
          );
        }
        requests = database.listProofRequests(id);
      }
      return serialize({ incident: database.getIncidentById(id), proofRequests: requests });
    } catch (error) {
      return sendError(reply, 404, "PROOF_STATUS_UNAVAILABLE", error);
    }
  });

  app.post<{ Params: { id: string }; Body: unknown }>("/incidents/:id/prepare-default", async (request, reply) => {
    const id = operationStates.get(request)?.operationId ?? operationId();
    try {
      const incident = database.getIncidentById(incidentId(request.params));
      if (!dependencies.executionService || !dependencies.assetManagerReader) {
        return sendError(reply, 503, "EXECUTION_PREPARATION_UNAVAILABLE", "Asset Manager reader and execution service are required");
      }
      const body = objectBody(request.body);
      const proofRequestId = Number(body.proofRequestId);
      if (!Number.isSafeInteger(proofRequestId) || proofRequestId < 1) {
        throw new Error("proofRequestId must be a positive integer");
      }
      const proofRequest = database.getProofRequestById(proofRequestId);
      if (proofRequest.incidentId !== incident.id) {
        throw new Error("Proof request does not belong to the incident");
      }
      if (proofRequest.status !== "CONFIRMED" || !proofRequest.proofPayload) {
        throw new Error("Proof request is not confirmed");
      }
      const state = await dependencies.assetManagerReader.getRedemptionRequestState(incident.redemptionRequestId);
      const existing = database.listExecutions(incident.id).find((execution) =>
        execution.status === "PREPARED" || execution.status === "PENDING" || execution.status === "CONFIRMED");
      if (existing) {
        throw new Error("An active execution already exists for this incident");
      }
      const prepared = dependencies.executionService.prepare(
        executionContext(incident, proofRequest, state, "NOT_STARTED"),
      );
      const executorAddress = stringField(
        body.executorAddress,
        "executorAddress",
        config.OPERATOR_ADDRESS ?? "manual-review",
      );
      const execution = database.createExecution({
        incidentId: incident.id,
        executorAddress,
        mode: config.EXECUTION_MODE,
        status: "PREPARED",
      });
      const nextIncident = database.updateIncidentStatus(incident.id, "EXECUTION_READY");
      return serialize({ operationId: id, prepared, execution, incident: nextIncident });
    } catch (error) {
      return sendError(reply, 400, "DEFAULT_PREPARATION_FAILED", error);
    }
  });

  app.post<{ Params: { id: string }; Body: unknown }>("/incidents/:id/record-default", async (request, reply) => {
    const id = operationStates.get(request)?.operationId ?? operationId();
    try {
      const incident = database.getIncidentById(incidentId(request.params));
      const body = objectBody(request.body);
      const proofRequestId = Number(body.proofRequestId);
      if (!Number.isSafeInteger(proofRequestId) || proofRequestId < 1) {
        throw new Error("proofRequestId must be a positive integer");
      }
      const proofRequest = database.getProofRequestById(proofRequestId);
      if (proofRequest.incidentId !== incident.id) {
        throw new Error("Proof request does not belong to the incident");
      }
      if (proofRequest.status !== "CONFIRMED") {
        throw new Error("Proof request is not confirmed");
      }
      const active = database.listExecutions(incident.id).find((execution) => execution.status === "PREPARED");
      if (!active) {
        throw new Error("No prepared execution exists for this incident");
      }
      const txHash = bytes32Field(body.txHash, "txHash");
      const now = new Date().toISOString();
      const execution = database.updateExecution(active.id, {
        status: "PENDING",
        txHash,
        submittedAt: now,
      });
      const nextIncident = database.updateIncidentStatus(incident.id, "EXECUTION_PENDING");
      return serialize({ operationId: id, execution, incident: nextIncident });
    } catch (error) {
      return sendError(reply, 400, "DEFAULT_RECORD_FAILED", error);
    }
  });

  app.post<{ Params: { id: string }; Body: unknown }>("/incidents/:id/execute", async (request, reply) => {
    return executionLock.run(request.params.id, async () => {
      const id = operationStates.get(request)?.operationId ?? operationId();
      try {
        const incident = database.getIncidentById(incidentId(request.params));
        if (!dependencies.executionService || !dependencies.assetManagerReader) {
          return sendError(reply, 503, "EXECUTION_UNAVAILABLE", "Asset Manager reader and execution service are required");
        }
        const body = objectBody(request.body);
        const active = database.listExecutions(incident.id).find((execution) => execution.status === "PREPARED");
        if (!active) {
          throw new Error("No prepared execution exists for this incident");
        }
        const proofRequestId = Number(body.proofRequestId);
        const proofRequest = database.getProofRequestById(proofRequestId);
        if (proofRequest.incidentId !== incident.id) {
          throw new Error("Proof request does not belong to the incident");
        }
        const state = await dependencies.assetManagerReader.getRedemptionRequestState(incident.redemptionRequestId);
        const context = executionContext(incident, proofRequest, state, activeExecutionStatus(active.status));
        const prepared = dependencies.executionService.prepare({ ...context, executionStatus: "NOT_STARTED" });
        const callerAddress = stringField(body.operatorAddress, "operatorAddress", config.OPERATOR_ADDRESS) as Address;
        const result = await dependencies.executionService.execute(context, prepared.transaction, callerAddress);
        const now = new Date().toISOString();
        const execution = result.status === "CONFIRMED"
          ? database.updateExecution(active.id, {
              status: "CONFIRMED",
              txHash: result.txHash,
              submittedAt: now,
              confirmedAt: now,
            })
          : database.updateExecution(active.id, {
              status: "FAILED",
              txHash: result.txHash,
              submittedAt: now,
              failureCode: result.failureCode,
            });
        const nextIncident = database.updateIncidentStatus(
          incident.id,
          result.status === "CONFIRMED" ? "DEFAULT_CONFIRMED" : "EXECUTION_FAILED",
        );
        return serialize({ operationId: id, result, execution, incident: nextIncident });
      } catch (error) {
        return sendError(reply, 400, "DEFAULT_EXECUTION_FAILED", error);
      }
    });
  });

  return app;
}
