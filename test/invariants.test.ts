import { describe, expect, it } from "vitest";
import type { Address, Hex } from "viem";
import { FXRP_ASSET_MANAGER_COSTON2 } from "../src/protocol/fxrp.js";
import { assertDefaultExecutionInvariants, type DefaultExecutionInvariantInput } from "../src/protocol/invariants.js";

const requestId = 42n;
const destinationAddressHash = `0x${"33".repeat(32)}` as Hex;
const paymentReference = `0x${"44".repeat(32)}` as Hex;
const zeroBytes32 = `0x${"00".repeat(32)}` as Hex;

const validInput: DefaultExecutionInvariantInput = {
  chainId: 114,
  assetManager: FXRP_ASSET_MANAGER_COSTON2,
  requestId,
  requestState: {
    redemptionRequestId: requestId,
    status: "ACTIVE",
  },
  proof: {
    merkleProof: [`0x${"55".repeat(32)}`],
    data: {
      attestationType: `0x${"11".repeat(32)}`,
      sourceId: `0x${"22".repeat(32)}`,
      votingRound: 10n,
      lowestUsedTimestamp: 1_700_000_000n,
      requestBody: {
        minimalBlockNumber: 100n,
        deadlineBlockNumber: 200n,
        deadlineTimestamp: 1_700_000_100n,
        destinationAddressHash,
        amount: 1_000_000n,
        standardPaymentReference: paymentReference,
        checkSourceAddresses: false,
        sourceAddressesRoot: zeroBytes32,
      },
      responseBody: {
        minimalBlockTimestamp: 1_700_000_010n,
        firstOverflowBlockNumber: 201n,
        firstOverflowBlockTimestamp: 1_700_000_110n,
      },
    },
  },
  expectedPayment: {
    minimalBlockNumber: 100n,
    deadlineBlockNumber: 200n,
    deadlineTimestamp: 1_700_000_100n,
    destinationAddressHash,
    amount: 1_000_000n,
    standardPaymentReference: paymentReference,
  },
  executionStatus: "NOT_STARTED",
};

describe("redemption default invariants", () => {
  it("accepts a matching active request and proof", () => {
    expect(() => assertDefaultExecutionInvariants(validInput)).not.toThrow();
  });

  it("rejects the wrong network and contract target", () => {
    expect(() => assertDefaultExecutionInvariants({ ...validInput, chainId: 1 }))
      .toThrow("expected Coston2 chain ID 114");
    expect(() => assertDefaultExecutionInvariants({
      ...validInput,
      assetManager: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" as Address,
    })).toThrow("verified Coston2 FXRP Asset Manager");
  });

  it("rejects request ID and non-active state mismatches", () => {
    expect(() => assertDefaultExecutionInvariants({
      ...validInput,
      requestId: 43n,
    })).toThrow("request ID");
    expect(() => assertDefaultExecutionInvariants({
      ...validInput,
      requestState: { redemptionRequestId: requestId, status: "SUCCESSFUL" },
    })).toThrow("not active");
  });

  it("rejects a proof that does not match the payment request", () => {
    expect(() => assertDefaultExecutionInvariants({
      ...validInput,
      proof: {
        ...validInput.proof,
        data: { ...validInput.proof.data, requestBody: { ...validInput.proof.data.requestBody, amount: 999n } },
      },
    })).toThrow("does not match");
  });

  it("rejects invalid deadline response and duplicate execution", () => {
    expect(() => assertDefaultExecutionInvariants({
      ...validInput,
      proof: {
        ...validInput.proof,
        data: { ...validInput.proof.data, responseBody: { ...validInput.proof.data.responseBody, firstOverflowBlockNumber: 200n } },
      },
    })).toThrow("both redemption deadlines");
    expect(() => assertDefaultExecutionInvariants({
      ...validInput,
      executionStatus: "SUBMITTED",
    })).toThrow("Duplicate redemption default execution");
  });
});
