import { describe, expect, it } from "vitest";
import type { Address, Hex, PublicClient } from "viem";
import { createAssetManagerReader } from "../src/protocol/asset-manager-reader.js";

const agentVault = "0x1111111111111111111111111111111111111111" as Address;
const redeemer = "0x2222222222222222222222222222222222222222" as Address;
const executor = "0x3333333333333333333333333333333333333333" as Address;
const paymentReference = `0x${"ab".repeat(32)}` as Hex;
const transactionHash = `0x${"cd".repeat(32)}` as Hex;

function fixtureClient() {
  return {
    getLogs: async () => [{
      blockNumber: 100n,
      transactionHash,
      logIndex: 2,
      args: {
        agentVault,
        redeemer,
        requestId: 7n,
        paymentAddress: "rExampleXrpAddress",
        valueUBA: 1_000_000n,
        feeUBA: 10_000n,
        firstUnderlyingBlock: 80n,
        lastUnderlyingBlock: 90n,
        lastUnderlyingTimestamp: 1_700_000_000n,
        paymentReference,
        executor,
        executorFeeNatWei: 5n,
      },
    }],
    readContract: async () => ({
      redemptionRequestId: 7n,
      status: 0,
      agentVault,
      redeemer,
      paymentAddress: "rExampleXrpAddress",
      paymentReference,
      valueUBA: 1_000_000n,
      feeUBA: 10_000n,
      poolFeeShareBIPS: 500,
      firstUnderlyingBlock: 80n,
      lastUnderlyingBlock: 90n,
      lastUnderlyingTimestamp: 1_700_000_000n,
      timestamp: 1_699_999_000n,
      poolSelfClose: false,
      transferToCoreVault: false,
      executor,
      executorFeeNatWei: 5n,
    }),
  } as unknown as PublicClient;
}

describe("Asset Manager read adapter", () => {
  it("normalizes RedemptionRequested logs into typed event records", async () => {
    const reader = createAssetManagerReader(fixtureClient());

    await expect(reader.getRedemptionRequestedEvents(90n, 100n)).resolves.toEqual([{
      agentVault,
      redeemer,
      requestId: 7n,
      paymentAddress: "rExampleXrpAddress",
      valueUBA: 1_000_000n,
      feeUBA: 10_000n,
      firstUnderlyingBlock: 80n,
      lastUnderlyingBlock: 90n,
      lastUnderlyingTimestamp: 1_700_000_000n,
      paymentReference,
      executor,
      executorFeeNatWei: 5n,
      blockNumber: 100n,
      transactionHash,
      logIndex: 2,
    }]);
  });

  it("reads and labels redemption request status", async () => {
    const reader = createAssetManagerReader(fixtureClient());

    await expect(reader.getRedemptionRequestState(7n)).resolves.toMatchObject({
      redemptionRequestId: 7n,
      status: "ACTIVE",
      statusCode: 0,
      paymentAddress: "rExampleXrpAddress",
      poolFeeShareBIPS: 500,
    });
  });

  it("rejects an inverted block range", async () => {
    const reader = createAssetManagerReader(fixtureClient());

    await expect(reader.getRedemptionRequestedEvents(101n, 100n)).rejects.toThrow(
      "fromBlock must be less than or equal to toBlock",
    );
  });
});
