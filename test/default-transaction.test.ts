import { decodeFunctionData } from "viem";
import { describe, expect, it } from "vitest";
import {
  buildRedemptionPaymentDefaultTransaction,
  type ReferencedPaymentNonexistenceProof,
} from "../src/protocol/default-transaction.js";
import {
  FXRP_ASSET_MANAGER_ABI,
  FXRP_ASSET_MANAGER_COSTON2,
} from "../src/protocol/fxrp.js";

const proof: ReferencedPaymentNonexistenceProof = {
  attestationType: `0x${"11".repeat(32)}`,
  sourceId: `0x${"22".repeat(32)}`,
  votingRound: 10n,
  lowestUsedTimestamp: 1_700_000_000n,
  requestBody: {
    minimalBlockNumber: 100n,
    deadlineBlockNumber: 200n,
    deadlineTimestamp: 1_700_000_100n,
    destinationAddressHash: `0x${"33".repeat(32)}`,
    amount: 1_000_000n,
    standardPaymentReference: `0x${"44".repeat(32)}`,
    checkSourceAddresses: false,
    sourceAddressesRoot: `0x${"00".repeat(32)}`,
  },
  responseBody: {
    minimalBlockTimestamp: 1_700_000_010n,
    firstOverflowBlockNumber: 201n,
    firstOverflowBlockTimestamp: 1_700_000_110n,
  },
};

describe("redemption default transaction builder", () => {
  it("encodes the official proof tuple and request ID", () => {
    const transaction = buildRedemptionPaymentDefaultTransaction(proof, 42n);
    const decoded = decodeFunctionData({
      abi: FXRP_ASSET_MANAGER_ABI,
      data: transaction.data,
    });

    expect(transaction.to).toBe(FXRP_ASSET_MANAGER_COSTON2);
    expect(transaction.value).toBe(0n);
    expect(decoded.functionName).toBe("redemptionPaymentDefault");
    expect(decoded.args?.[1]).toBe(42n);
    expect(decoded.args?.[0]).toEqual([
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
    ]);
  });

  it("rejects source-address checks for FXRP proofs", () => {
    expect(() => buildRedemptionPaymentDefaultTransaction({
      ...proof,
      requestBody: { ...proof.requestBody, checkSourceAddresses: true },
    }, 42n)).toThrow("must disable source-address checks");
  });
});
