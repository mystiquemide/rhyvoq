import { describe, expect, it } from "vitest";
import type { Address, Hex } from "viem";
import { buildApp } from "../src/app.js";
import type { AppConfig } from "../src/config.js";
import { FXRP_ASSET_MANAGER_COSTON2 } from "../src/protocol/fxrp.js";
import { ExecutionService } from "../src/services/execution.js";
import { RhyvoqDatabase } from "../src/storage/database.js";

const operator = "0x1111111111111111111111111111111111111111" as Address;
const config: AppConfig = {
  PORT: 3000,
  HOST: "127.0.0.1",
  NETWORK_NAME: "Coston2",
  CHAIN_ID: 114,
  EXECUTION_MODE: "testnet_operator_key",
  OPERATOR_ADDRESS: operator,
};

const proofPayload = `{"response":{"attestationType":"0x${"11".repeat(32)}","sourceId":"0x${"22".repeat(32)}","votingRound":10,"lowestUsedTimestamp":1700000000,"requestBody":{"minimalBlockNumber":100,"deadlineBlockNumber":200,"deadlineTimestamp":1700000100,"destinationAddressHash":"0x${"33".repeat(32)}","amount":1000000,"standardPaymentReference":"0x${"44".repeat(32)}","checkSourceAddresses":false,"sourceAddressesRoot":"0x${"00".repeat(32)}"},"responseBody":{"minimalBlockTimestamp":1700000010,"firstOverflowBlockNumber":201,"firstOverflowBlockTimestamp":1700000110}},"proof":["0x${"55".repeat(32)}"]}`;

describe("incident API routes", () => {
  it("supports fixture, incident, payment, proof, prepare, and execute flows", async () => {
    const database = new RhyvoqDatabase();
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
          expect(requestBody.destinationAddressHash).toBe(`0x${"33".repeat(32)}`);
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
        destinationAddressHash: `0x${"33".repeat(32)}`,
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
});
