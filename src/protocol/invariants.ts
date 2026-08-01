import type { Address, Hex } from "viem";
import { COSTON2_CHAIN_ID } from "../network.js";
import {
  FXRP_ASSET_MANAGER_COSTON2,
} from "./fxrp.js";
import type { RedemptionRequestState } from "./asset-manager-reader.js";
import type { ReferencedPaymentNonexistenceProof } from "./default-transaction.js";

export type ExecutionStatus = "NOT_STARTED" | "SUBMITTED" | "CONFIRMED";

export interface ExpectedPaymentWindow {
  minimalBlockNumber: bigint;
  deadlineBlockNumber: bigint;
  deadlineTimestamp: bigint;
  destinationAddressHash: Hex;
  amount: bigint;
  standardPaymentReference: Hex;
}

export interface DefaultExecutionInvariantInput {
  chainId: number;
  assetManager: Address;
  requestId: bigint;
  requestState: Pick<RedemptionRequestState, "redemptionRequestId" | "status">;
  proof: ReferencedPaymentNonexistenceProof;
  expectedPayment: ExpectedPaymentWindow;
  executionStatus: ExecutionStatus;
}

function sameBytes32(left: Hex, right: Hex): boolean {
  return left.toLowerCase() === right.toLowerCase();
}

export function assertDefaultExecutionInvariants(
  input: DefaultExecutionInvariantInput,
): void {
  if (input.chainId !== COSTON2_CHAIN_ID) {
    throw new Error(`Unsupported execution chain ${input.chainId}; expected Coston2 chain ID ${COSTON2_CHAIN_ID}`);
  }

  if (input.assetManager.toLowerCase() !== FXRP_ASSET_MANAGER_COSTON2.toLowerCase()) {
    throw new Error("Execution target is not the verified Coston2 FXRP Asset Manager");
  }

  if (input.requestId < 0n || input.requestState.redemptionRequestId !== input.requestId) {
    throw new Error("Redemption request ID does not match onchain request state");
  }

  if (input.requestState.status !== "ACTIVE") {
    throw new Error(`Redemption request is not active: ${input.requestState.status}`);
  }

  const requestBody = input.proof.data.requestBody;
  const expected = input.expectedPayment;
  if (
    requestBody.minimalBlockNumber !== expected.minimalBlockNumber ||
    requestBody.deadlineBlockNumber !== expected.deadlineBlockNumber ||
    requestBody.deadlineTimestamp !== expected.deadlineTimestamp ||
    requestBody.amount !== expected.amount ||
    !sameBytes32(requestBody.destinationAddressHash, expected.destinationAddressHash) ||
    !sameBytes32(requestBody.standardPaymentReference, expected.standardPaymentReference)
  ) {
    throw new Error("FDC proof does not match the redemption payment request");
  }

  if (requestBody.checkSourceAddresses || !sameBytes32(requestBody.sourceAddressesRoot, `0x${"00".repeat(32)}`)) {
    throw new Error("FXRP proof source-address settings are invalid");
  }

  if (
    input.proof.data.responseBody.firstOverflowBlockNumber <= requestBody.deadlineBlockNumber ||
    input.proof.data.responseBody.firstOverflowBlockTimestamp <= requestBody.deadlineTimestamp
  ) {
    throw new Error("FDC proof response does not pass both redemption deadlines");
  }

  if (input.executionStatus !== "NOT_STARTED") {
    throw new Error(`Duplicate redemption default execution: ${input.executionStatus}`);
  }
}
