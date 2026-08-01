import { describe, expect, it } from "vitest";
import { encodeAbiParameters, encodeEventTopics, type Address, type Hex } from "viem";
import { FXRP_ASSET_MANAGER_ABI, FXRP_ASSET_MANAGER_COSTON2 } from "../src/protocol/fxrp.js";
import { buildRedemptionPaymentDefaultTransaction } from "../src/protocol/default-transaction.js";
import { ExecutionService, type ExecutionChain, type ExecutionContext, type ExecutionWallet } from "../src/services/execution.js";

const operator = "0x1111111111111111111111111111111111111111" as Address;
const destinationAddressHash = `0x${"33".repeat(32)}` as Hex;
const paymentReference = `0x${"44".repeat(32)}` as Hex;

function redemptionDefaultLog(requestId: bigint) {
  return {
    address: FXRP_ASSET_MANAGER_COSTON2,
    topics: [...encodeEventTopics({
      abi: FXRP_ASSET_MANAGER_ABI,
      eventName: "RedemptionDefault",
      args: [operator, operator, requestId],
    })] as Hex[],
    data: encodeAbiParameters(
      [
        { type: "uint256" },
        { type: "uint256" },
        { type: "uint256" },
      ],
      [1_000_000n, 2n, 3n],
    ),
  };
}

const context: ExecutionContext = {
  chainId: 114,
  assetManager: FXRP_ASSET_MANAGER_COSTON2,
  requestId: 42n,
  requestState: {
    redemptionRequestId: 42n,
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
        sourceAddressesRoot: `0x${"00".repeat(32)}`,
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

function chain(overrides: Partial<ExecutionChain> = {}): ExecutionChain {
  return {
    getChainId: async () => 114,
    waitForTransactionReceipt: async () => ({
      status: "success",
      blockNumber: 500n,
      logs: [redemptionDefaultLog(42n)],
    }),
    ...overrides,
  };
}

function wallet(overrides: Partial<ExecutionWallet> = {}): ExecutionWallet {
  return {
    address: operator,
    sendTransaction: async () => `0x${"aa".repeat(32)}` as Hex,
    ...overrides,
  };
}

describe("transaction execution service", () => {
  it("prepares the exact default transaction without submitting", () => {
    const service = new ExecutionService({ mode: "manual", chain: chain() });

    const prepared = service.prepare(context);

    expect(prepared.status).toBe("PREPARED");
    expect(prepared.network).toEqual({ name: "Coston2", chainId: 114 });
    expect(prepared.transaction).toEqual(
      buildRedemptionPaymentDefaultTransaction(context.proof, context.requestId),
    );
  });

  it("blocks submission in manual mode", async () => {
    const service = new ExecutionService({ mode: "manual", chain: chain(), wallet: wallet(), operatorAddress: operator });
    const transaction = service.prepare(context).transaction;

    await expect(service.execute(context, transaction, operator)).rejects.toThrow("manual execution mode");
  });

  it("requires the configured operator and Coston2 chain", async () => {
    const service = new ExecutionService({
      mode: "testnet_operator_key",
      chain: chain({ getChainId: async () => 1 }),
      wallet: wallet(),
      operatorAddress: operator,
    });
    const transaction = service.prepare(context).transaction;

    await expect(service.execute(context, transaction, "0x2222222222222222222222222222222222222222" as Address))
      .rejects.toThrow("configured Coston2 operator");
    await expect(service.execute(context, transaction, operator))
      .rejects.toThrow("expected Coston2 chain ID 114");
  });

  it("confirms a successful operator transaction", async () => {
    const service = new ExecutionService({
      mode: "testnet_operator_key",
      chain: chain(),
      wallet: wallet(),
      operatorAddress: operator,
    });
    const transaction = service.prepare(context).transaction;

    await expect(service.execute(context, transaction, operator)).resolves.toEqual({
      status: "CONFIRMED",
      txHash: `0x${"aa".repeat(32)}`,
      blockNumber: 500n,
      protocolEvent: {
        name: "RedemptionDefault",
        requestId: 42n,
        agentVault: operator,
        redeemer: operator,
        redemptionAmountUBA: 1_000_000n,
        redeemedVaultCollateralWei: 2n,
        redeemedPoolCollateralWei: 3n,
      },
    });
  });

  it("does not confirm a successful receipt without the matching protocol event", async () => {
    const service = new ExecutionService({
      mode: "testnet_operator_key",
      chain: chain({
        waitForTransactionReceipt: async () => ({ status: "success", blockNumber: 502n, logs: [] }),
      }),
      wallet: wallet(),
      operatorAddress: operator,
    });
    const transaction = service.prepare(context).transaction;

    await expect(service.execute(context, transaction, operator)).resolves.toEqual({
      status: "FAILED",
      txHash: `0x${"aa".repeat(32)}`,
      blockNumber: 502n,
      failureCode: "PROTOCOL_EVENT_MISSING",
    });
  });

  it("returns a failed result for a reverted receipt and rejects replay", async () => {
    const service = new ExecutionService({
      mode: "testnet_operator_key",
      chain: chain({
        waitForTransactionReceipt: async () => ({ status: "reverted", blockNumber: 501n, logs: [] }),
      }),
      wallet: wallet(),
      operatorAddress: operator,
    });
    const transaction = service.prepare(context).transaction;

    await expect(service.execute(context, transaction, operator)).resolves.toMatchObject({
      status: "FAILED",
      failureCode: "TRANSACTION_REVERTED",
    });
    await expect(service.execute({ ...context, executionStatus: "CONFIRMED" }, transaction, operator))
      .rejects.toThrow("Duplicate redemption default execution");
  });
});
