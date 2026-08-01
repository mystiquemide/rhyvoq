import { describe, expect, it } from "vitest";
import type { Address, Hex } from "viem";
import { buildApp, type StructuredOperationLogEntry } from "../src/app.js";
import type { AppConfig } from "../src/config.js";
import { hashXrplAddress } from "../src/domain/xrpl-address.js";
import { FXRP_ASSET_MANAGER_COSTON2 } from "../src/protocol/fxrp.js";
import { ExecutionService } from "../src/services/execution.js";
import { ExecutionLock } from "../src/services/execution-lock.js";
import { RhyvoqDatabase } from "../src/storage/database.js";

const operator = "0x1111111111111111111111111111111111111111" as Address;
const config: AppConfig = {
  PORT: 3000,
  HOST: "127.0.0.1",
  NETWORK_NAME: "Coston2",
  CHAIN_ID: 114,
  EXECUTION_MODE: "testnet_operator_key",
  DATABASE_PATH: ":memory:",
  LOG_OPERATIONS: false,
  OPERATOR_ADDRESS: operator,
};

const fixtureDestinationHash = hashXrplAddress("rFixtureXrpAddress");
const proofPayload = `{"response":{"attestationType":"0x${"11".repeat(32)}","sourceId":"0x${"22".repeat(32)}","votingRound":10,"lowestUsedTimestamp":1700000000,"requestBody":{"minimalBlockNumber":100,"deadlineBlockNumber":200,"deadlineTimestamp":1700000100,"destinationAddressHash":"${fixtureDestinationHash}","amount":1000000,"standardPaymentReference":"0x${"44".repeat(32)}","checkSourceAddresses":false,"sourceAddressesRoot":"0x${"00".repeat(32)}"},"responseBody":{"minimalBlockTimestamp":1700000010,"firstOverflowBlockNumber":201,"firstOverflowBlockTimestamp":1700000110}},"proof":["0x${"55".repeat(32)}"]}`;

describe("incident API routes", () => {
  it("supports fixture, incident, payment, proof, prepare, and execute flows", async () => {
    const database = new RhyvoqDatabase();
    const logs: StructuredOperationLogEntry[] = [];
    let sent = 0;
    const app = buildApp(config, {
      database,
      paymentProvider: {
        async listPayments() {
          return [{
            hash: "A".repeat(64),
            ledgerIndex: 150,
            destination: "rFixtureXrpAddress",
            amountDrops: 1_000_000n,
            deliveredAmountDrops: 1_000_000n,
            transactionResult: "tesSUCCESS",
            validated: true,
            memos: [{ memoData: "44".repeat(32), memoType: null, memoFormat: null }],
          }];
        },
      },
      fdcRequestProvider: {
        async prepareReferencedPaymentNonexistence(requestBody) {
          expect(requestBody.destinationAddressHash).toBe(fixtureDestinationHash);
          return {
            status: "VALID" as const,
            attestationType: `0x${"11".repeat(32)}` as Hex,
            sourceId: `0x${"22".repeat(32)}` as Hex,
            requestBody,
            abiEncodedRequest: "0x1234" as Hex,
          };
        },
      },
      assetManagerReader: {
        async getRedemptionRequestState() {
          return { redemptionRequestId: 1n, status: "ACTIVE" } as never;
        },
      },
      executionService: new ExecutionService({
        mode: "testnet_operator_key",
        chain: {
          async getChainId() { return 114; },
          async waitForTransactionReceipt() {
            return { status: "success" as const, blockNumber: 500n };
          },
        },
        wallet: {
          address: operator,
          async sendTransaction() {
            sent += 1;
            return `0x${"aa".repeat(32)}` as Hex;
          },
        },
        operatorAddress: operator,
      }),
      operationLogger: (entry) => logs.push(entry),
    });

    const fixture = await app.inject({
      method: "POST",
      url: "/fixtures/redemption",
      payload: {},
    });
    expect(fixture.statusCode).toBe(201);
    const incidentId = fixture.json().incident.id as number;

    expect((await app.inject({ method: "GET", url: "/incidents" })).json()).toMatchObject({ count: 1 });
    expect((await app.inject({ method: "GET", url: `/incidents/${incidentId}` })).statusCode).toBe(200);

    const payment = await app.inject({
      method: "POST",
      url: `/incidents/${incidentId}/payment-check`,
      payload: {},
    });
    expect(payment.statusCode).toBe(200);
    expect(payment.json().result.status).toBe("MATCHED");

    const proofRequest = await app.inject({
      method: "POST",
      url: `/incidents/${incidentId}/proof-request`,
      payload: {
        votingRoundId: "10",
      },
    });
    expect(proofRequest.statusCode).toBe(201);
    const proofRequestId = proofRequest.json().proofRequest.id as number;
    database.updateProofRequest(proofRequestId, {
      status: "CONFIRMED",
      proofPayload,
      proofPayloadHash: "0xproof",
    });

    const proof = await app.inject({ method: "GET", url: `/incidents/${incidentId}/proof` });
    expect(proof.statusCode).toBe(200);
    expect(proof.json().proofRequests[0].status).toBe("CONFIRMED");

    const prepared = await app.inject({
      method: "POST",
      url: `/incidents/${incidentId}/prepare-default`,
      payload: { proofRequestId },
    });
    expect(prepared.statusCode).toBe(200);
    expect(prepared.json().prepared.transaction.to.toLowerCase()).toBe(FXRP_ASSET_MANAGER_COSTON2.toLowerCase());

    const executed = await app.inject({
      method: "POST",
      url: `/incidents/${incidentId}/execute`,
      payload: { proofRequestId, operatorAddress: operator },
    });
    expect(executed.statusCode).toBe(200);
    expect(executed.json().result.status).toBe("CONFIRMED");
    expect(executed.json().incident.status).toBe("EXECUTION_PENDING");
    expect(sent).toBe(1);

    const evidence = await app.inject({ method: "GET", url: `/incidents/${incidentId}/evidence` });
    expect(evidence.statusCode).toBe(200);
    expect(evidence.json().events).toContainEqual(expect.objectContaining({ name: "RedemptionDefault" }));
    expect(evidence.json().proofRequests[0]).not.toHaveProperty("proofPayload");
    expect(evidence.json().operations).toEqual(expect.arrayContaining([
      expect.objectContaining({
        stateFrom: "EXECUTION_READY",
        stateTo: "EXECUTION_PENDING",
        txHash: `0x${"aa".repeat(32)}`,
      }),
    ]));
    expect(logs).toEqual(expect.arrayContaining([
      expect.objectContaining({ operation: "/incidents/:id/execute", resultCode: "OK" }),
    ]));

    await app.close();
    database.close();
  });

  it("returns explicit provider and not-found errors", async () => {
    const app = buildApp({
      ...config,
      EXECUTION_MODE: "manual",
      OPERATOR_ADDRESS: undefined,
    });

    expect((await app.inject({ method: "GET", url: "/incidents/999" })).statusCode).toBe(404);
    const fixture = await app.inject({ method: "POST", url: "/fixtures/redemption", payload: {} });
    const id = fixture.json().incident.id as number;
    expect((await app.inject({ method: "POST", url: `/incidents/${id}/payment-check`, payload: {} })).statusCode)
      .toBe(503);
    expect((await app.inject({ method: "POST", url: `/incidents/${id}/proof-request`, payload: {} })).statusCode)
      .toBe(503);

    await app.close();
  });

  it("replays an idempotent result and serializes different keys through one execution lock", async () => {
    const database = new RhyvoqDatabase();
    const incident = database.createIncident({
      chainId: 114,
      assetManagerAddress: FXRP_ASSET_MANAGER_COSTON2,
      redemptionRequestId: 99n,
      agentVault: "0x1111111111111111111111111111111111111111",
      redeemer: "0x2222222222222222222222222222222222222222",
      underlyingAddress: "rFixtureXrpAddress",
      paymentReference: `0x${"44".repeat(32)}`,
      valueUBA: 1_000_000n,
      feeUBA: 0n,
      firstUnderlyingBlock: 100n,
      lastUnderlyingBlock: 200n,
      lastUnderlyingTimestamp: 1_700_000_100n,
      status: "EXECUTION_READY",
    });
    const proofRequest = database.createProofRequest({
      incidentId: incident.id,
      attestationType: `0x${"11".repeat(32)}`,
      requestPayloadHash: "0xrequest",
      status: "CONFIRMED",
      proofPayload,
      proofPayloadHash: "0xproof",
    });
    database.createExecution({
      incidentId: incident.id,
      executorAddress: operator,
      mode: "testnet_operator_key",
      status: "PREPARED",
    });
    let attempts = 0;
    const app = buildApp(config, {
      database,
      executionLock: new ExecutionLock(),
      assetManagerReader: {
        async getRedemptionRequestState() {
          return { redemptionRequestId: 99n, status: "ACTIVE" } as never;
        },
      },
      executionService: {
        prepare() {
          return {
            status: "PREPARED" as const,
            network: { name: "Coston2" as const, chainId: 114 },
            transaction: { to: FXRP_ASSET_MANAGER_COSTON2, data: "0x1234" as Hex, value: 0n },
          };
        },
        async execute() {
          attempts += 1;
          await new Promise((resolve) => setTimeout(resolve, 10));
          return {
            status: "CONFIRMED" as const,
            txHash: `0x${"bb".repeat(32)}` as Hex,
            blockNumber: 600n,
          };
        },
      },
    });

    const responses = await Promise.all([
      app.inject({
        method: "POST",
        url: `/incidents/${incident.id}/execute`,
        headers: { "idempotency-key": "attempt-a" },
        payload: { proofRequestId: proofRequest.id, operatorAddress: operator },
      }),
      app.inject({
        method: "POST",
        url: `/incidents/${incident.id}/execute`,
        headers: { "idempotency-key": "attempt-b" },
        payload: { proofRequestId: proofRequest.id, operatorAddress: operator },
      }),
    ]);

    expect(attempts).toBe(1);
    expect(responses.map((response) => response.statusCode).sort()).toEqual([200, 400]);
    const retry = await app.inject({
      method: "POST",
      url: `/incidents/${incident.id}/execute`,
      headers: { "idempotency-key": "attempt-a" },
      payload: { proofRequestId: proofRequest.id, operatorAddress: operator },
    });
    expect(retry.statusCode).toBe(200);
    expect(retry.json().result.status).toBe("CONFIRMED");
    expect(attempts).toBe(1);

    await app.close();
    database.close();
  });
});
