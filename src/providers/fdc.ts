import { stringToHex, type Hex } from "viem";

const MAX_UINT64 = (1n << 64n) - 1n;
const ZERO_BYTES32 = `0x${"00".repeat(32)}` as Hex;
const DEFAULT_ATTESTATION_TYPE = stringToHex("ReferencedPaymentNonexistence", { size: 32 });
const DEFAULT_SOURCE_ID = stringToHex("testXRP", { size: 32 });

export interface ReferencedPaymentNonexistenceRequestBody {
  minimalBlockNumber: bigint;
  deadlineBlockNumber: bigint;
  deadlineTimestamp: bigint;
  destinationAddressHash: Hex;
  amount: bigint;
  standardPaymentReference: Hex;
  checkSourceAddresses: boolean;
  sourceAddressesRoot: Hex;
}

export interface PreparedFdcRequest {
  status: "VALID";
  attestationType: Hex;
  sourceId: Hex;
  requestBody: ReferencedPaymentNonexistenceRequestBody;
  abiEncodedRequest: Hex;
}

export interface FdcRequestProvider {
  prepareReferencedPaymentNonexistence(
    requestBody: ReferencedPaymentNonexistenceRequestBody,
  ): Promise<PreparedFdcRequest>;
}

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;
type JsonObject = Record<string, unknown>;

function object(value: unknown): JsonObject {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid FDC verifier response");
  }
  return value as JsonObject;
}

function bytes32(value: Hex, field: string): Hex {
  if (!/^0x[0-9a-fA-F]{64}$/.test(value)) {
    throw new Error(`${field} must be exactly 32 bytes`);
  }
  return value;
}

function uint64(value: bigint, field: string): bigint {
  if (value < 0n || value > MAX_UINT64) {
    throw new Error(`${field} must fit uint64`);
  }
  return value;
}

function validateRequestBody(requestBody: ReferencedPaymentNonexistenceRequestBody): void {
  uint64(requestBody.minimalBlockNumber, "minimalBlockNumber");
  uint64(requestBody.deadlineBlockNumber, "deadlineBlockNumber");
  uint64(requestBody.deadlineTimestamp, "deadlineTimestamp");
  if (requestBody.minimalBlockNumber > requestBody.deadlineBlockNumber) {
    throw new Error("minimalBlockNumber must be less than or equal to deadlineBlockNumber");
  }
  bytes32(requestBody.destinationAddressHash, "destinationAddressHash");
  if (requestBody.amount < 0n) {
    throw new Error("amount must not be negative");
  }
  bytes32(requestBody.standardPaymentReference, "standardPaymentReference");
  if (requestBody.standardPaymentReference.toLowerCase() === ZERO_BYTES32) {
    throw new Error("standardPaymentReference must not be zero");
  }
  if (requestBody.checkSourceAddresses) {
    throw new Error("XRPL requests must disable source-address checks");
  }
  if (requestBody.sourceAddressesRoot.toLowerCase() !== ZERO_BYTES32) {
    throw new Error("XRPL requests must use a zero source-address root");
  }
}

export class FlareFdcVerifierProvider implements FdcRequestProvider {
  private readonly fetcher: Fetcher;

  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    fetcher: Fetcher = fetch,
  ) {
    this.fetcher = fetcher;
  }

  async prepareReferencedPaymentNonexistence(
    requestBody: ReferencedPaymentNonexistenceRequestBody,
  ): Promise<PreparedFdcRequest> {
    validateRequestBody(requestBody);

    const request = {
      attestationType: DEFAULT_ATTESTATION_TYPE,
      sourceId: DEFAULT_SOURCE_ID,
      requestBody: {
        minimalBlockNumber: requestBody.minimalBlockNumber.toString(),
        deadlineBlockNumber: requestBody.deadlineBlockNumber.toString(),
        deadlineTimestamp: requestBody.deadlineTimestamp.toString(),
        destinationAddressHash: requestBody.destinationAddressHash,
        amount: requestBody.amount.toString(),
        standardPaymentReference: requestBody.standardPaymentReference,
        checkSourceAddresses: false,
        sourceAddressesRoot: ZERO_BYTES32,
      },
    };

    const response = await this.fetcher(
      `${this.baseUrl.replace(/\/+$/, "")}/verifier/xrp/ReferencedPaymentNonexistence/prepareRequest`,
      {
        method: "POST",
        headers: {
          "X-API-KEY": this.apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(request),
      },
    );
    if (!response.ok) {
      throw new Error(`FDC verifier HTTP error ${response.status}`);
    }

    const result = object(await response.json());
    if (result.status !== "VALID") {
      throw new Error(`FDC verifier rejected request: ${String(result.status ?? "unknown")}`);
    }
    if (typeof result.abiEncodedRequest !== "string" || !/^0x[0-9a-fA-F]+$/.test(result.abiEncodedRequest)) {
      throw new Error("FDC verifier returned invalid abiEncodedRequest");
    }

    return {
      status: "VALID",
      attestationType: DEFAULT_ATTESTATION_TYPE,
      sourceId: DEFAULT_SOURCE_ID,
      requestBody,
      abiEncodedRequest: result.abiEncodedRequest as Hex,
    };
  }
}
