import { encodeFunctionData, type Address, type Hex } from "viem";
import {
  FXRP_ASSET_MANAGER_ABI,
  FXRP_ASSET_MANAGER_COSTON2,
} from "./fxrp.js";

const ZERO_BYTES32 = `0x${"00".repeat(32)}` as Hex;

export interface ReferencedPaymentNonexistenceProof {
  attestationType: Hex;
  sourceId: Hex;
  votingRound: bigint;
  lowestUsedTimestamp: bigint;
  requestBody: {
    minimalBlockNumber: bigint;
    deadlineBlockNumber: bigint;
    deadlineTimestamp: bigint;
    destinationAddressHash: Hex;
    amount: bigint;
    standardPaymentReference: Hex;
    checkSourceAddresses: boolean;
    sourceAddressesRoot: Hex;
  };
  responseBody: {
    minimalBlockTimestamp: bigint;
    firstOverflowBlockNumber: bigint;
    firstOverflowBlockTimestamp: bigint;
  };
}

export interface RedemptionPaymentDefaultTransaction {
  to: Address;
  data: Hex;
  value: bigint;
}

export function buildRedemptionPaymentDefaultTransaction(
  proof: ReferencedPaymentNonexistenceProof,
  redemptionRequestId: bigint,
  assetManager: Address = FXRP_ASSET_MANAGER_COSTON2,
): RedemptionPaymentDefaultTransaction {
  if (redemptionRequestId < 0n) {
    throw new Error("redemptionRequestId must not be negative");
  }

  if (proof.requestBody.checkSourceAddresses) {
    throw new Error("FXRP payment non-existence proofs must disable source-address checks");
  }

  if (proof.requestBody.sourceAddressesRoot.toLowerCase() !== ZERO_BYTES32) {
    throw new Error("FXRP payment non-existence proofs must use a zero source-address root");
  }

  return {
    to: assetManager,
    data: encodeFunctionData({
      abi: FXRP_ASSET_MANAGER_ABI,
      functionName: "redemptionPaymentDefault",
      args: [[
        proof.attestationType,
        proof.sourceId,
        proof.votingRound,
        proof.lowestUsedTimestamp,
        [
          proof.requestBody.minimalBlockNumber,
          proof.requestBody.deadlineBlockNumber,
          proof.requestBody.deadlineTimestamp,
          proof.requestBody.destinationAddressHash,
          proof.requestBody.amount,
          proof.requestBody.standardPaymentReference,
          proof.requestBody.checkSourceAddresses,
          proof.requestBody.sourceAddressesRoot,
        ],
        [
          proof.responseBody.minimalBlockTimestamp,
          proof.responseBody.firstOverflowBlockNumber,
          proof.responseBody.firstOverflowBlockTimestamp,
        ],
      ], redemptionRequestId],
    }),
    value: 0n,
  };
}
