import type { Hex } from "viem";
import type {
  ReferencedPaymentNonexistenceProof,
  ReferencedPaymentNonexistenceResponse,
} from "../protocol/default-transaction.js";

export interface FdcProofPollInput {
  votingRoundId: bigint;
  requestBytes: Hex;
}

export type FdcProofPollResult =
  | { status: "PENDING"; reason?: string }
  | { status: "CONFIRMED"; proof: ReferencedPaymentNonexistenceProof; rawPayload: string }
  | { status: "FAILED"; errorCode: string; reason?: string };

export interface FdcProofProvider {
  pollReferencedPaymentNonexistence(input: FdcProofPollInput): Promise<FdcProofPollResult>;
}

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;
type JsonObject = Record<string, unknown>;

function object(value: unknown, field: string): JsonObject {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Invalid FDC ${field}`);
  }
  return value as JsonObject;
}

function hex(value: unknown, field: string): Hex {
  if (typeof value !== "string" || !/^0x[0-9a-fA-F]+$/.test(value)) {
    throw new Error(`Invalid FDC ${field}`);
  }
  return value as Hex;
}

function bigintValue(value: unknown, field: string): bigint {
  if (typeof value === "bigint") {
    return value;
  }
  if (typeof value === "number" && Number.isInteger(value)) {
    return BigInt(value);
  }
  if (typeof value === "string" && /^\d+$/.test(value)) {
    return BigInt(value);
  }
  throw new Error(`Invalid FDC ${field}`);
}

function booleanValue(value: unknown, field: string): boolean {
  if (typeof value !== "boolean") {
    throw new Error(`Invalid FDC ${field}`);
  }
  return value;
}

function parseJsonLossless(payload: string): unknown {
  return JSON.parse(payload, (_key, value, context?: { source?: string }) => {
    if (context?.source && /^-?\d+$/.test(context.source)) {
      return BigInt(context.source);
    }
    return value;
  });
}

export function parseReferencedPaymentNonexistencePayload(
  payload: string,
): ReferencedPaymentNonexistenceProof {
  return parseReferencedPaymentNonexistenceProof(parseJsonLossless(payload));
}

export function parseReferencedPaymentNonexistenceProof(payload: unknown): ReferencedPaymentNonexistenceProof {
  const root = object(payload, "proof response");
  if (!Array.isArray(root.proof)) {
    throw new Error("Invalid FDC merkle proof");
  }
  const response = object(root.response, "response data");
  const requestBody = object(response.requestBody, "request body");
  const responseBody = object(response.responseBody, "response body");

  const data: ReferencedPaymentNonexistenceResponse = {
    attestationType: hex(response.attestationType, "attestationType"),
    sourceId: hex(response.sourceId, "sourceId"),
    votingRound: bigintValue(response.votingRound, "votingRound"),
    lowestUsedTimestamp: bigintValue(response.lowestUsedTimestamp, "lowestUsedTimestamp"),
    requestBody: {
      minimalBlockNumber: bigintValue(requestBody.minimalBlockNumber, "minimalBlockNumber"),
      deadlineBlockNumber: bigintValue(requestBody.deadlineBlockNumber, "deadlineBlockNumber"),
      deadlineTimestamp: bigintValue(requestBody.deadlineTimestamp, "deadlineTimestamp"),
      destinationAddressHash: hex(requestBody.destinationAddressHash, "destinationAddressHash"),
      amount: bigintValue(requestBody.amount, "amount"),
      standardPaymentReference: hex(requestBody.standardPaymentReference, "standardPaymentReference"),
      checkSourceAddresses: booleanValue(requestBody.checkSourceAddresses, "checkSourceAddresses"),
      sourceAddressesRoot: hex(requestBody.sourceAddressesRoot, "sourceAddressesRoot"),
    },
    responseBody: {
      minimalBlockTimestamp: bigintValue(responseBody.minimalBlockTimestamp, "minimalBlockTimestamp"),
      firstOverflowBlockNumber: bigintValue(responseBody.firstOverflowBlockNumber, "firstOverflowBlockNumber"),
      firstOverflowBlockTimestamp: bigintValue(responseBody.firstOverflowBlockTimestamp, "firstOverflowBlockTimestamp"),
    },
  };

  return {
    merkleProof: root.proof.map((value, index) => hex(value, `proof[${index}]`)),
    data,
  };
}

export class FlareFdcDataAvailabilityProvider implements FdcProofProvider {
  private readonly fetcher: Fetcher;

  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    fetcher: Fetcher = fetch,
  ) {
    this.fetcher = fetcher;
  }

  async pollReferencedPaymentNonexistence(input: FdcProofPollInput): Promise<FdcProofPollResult> {
    if (input.votingRoundId < 0n || input.votingRoundId > BigInt(Number.MAX_SAFE_INTEGER)) {
      return { status: "FAILED", errorCode: "INVALID_VOTING_ROUND", reason: "Voting round is outside JSON number range" };
    }

    const response = await this.fetcher(
      `${this.baseUrl.replace(/\/+$/, "")}/api/v1/fdc/proof-by-request-round`,
      {
        method: "POST",
        headers: {
          accept: "application/json",
          "x-api-key": this.apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          votingRoundId: Number(input.votingRoundId),
          requestBytes: input.requestBytes,
        }),
      },
    );

    const rawPayload = await response.text();
    if (response.status === 202) {
      return { status: "PENDING", reason: "DA layer has not finalized the proof" };
    }
    if (!response.ok) {
      if (
        response.status === 404
        || response.status === 409
        || response.status === 425
        || response.status === 429
        || (response.status === 400 && /attestation request not found|not finalized|not available/i.test(rawPayload))
      ) {
        return { status: "PENDING", reason: `DA layer returned HTTP ${response.status}` };
      }
      return { status: "FAILED", errorCode: `HTTP_${response.status}`, reason: rawPayload.slice(0, 200) };
    }

    let parsed: unknown;
    try {
      parsed = parseJsonLossless(rawPayload);
    } catch {
      return { status: "FAILED", errorCode: "INVALID_JSON" };
    }

    const root = object(parsed, "response");
    if (root.response !== undefined && Array.isArray(root.proof)) {
      try {
        return { status: "CONFIRMED", proof: parseReferencedPaymentNonexistenceProof(parsed), rawPayload };
      } catch (error) {
        return {
          status: "FAILED",
          errorCode: "INVALID_PROOF",
          reason: error instanceof Error ? error.message : "Invalid proof payload",
        };
      }
    }

    const status = typeof root.status === "string" ? root.status.toUpperCase() : undefined;
    if (status === "FAILED" || status === "ERROR" || root.error !== undefined) {
      return { status: "FAILED", errorCode: "DA_LAYER_FAILURE", reason: String(root.error ?? status ?? "unknown") };
    }
    return { status: "PENDING", reason: "Proof is not available yet" };
  }
}
