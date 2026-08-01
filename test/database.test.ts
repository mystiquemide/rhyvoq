import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RhyvoqDatabase } from "../src/storage/database.js";

const incidentInput = {
  chainId: 114,
  assetManagerAddress: "0xc1Ca88b937d0b528842F95d5731ffB586f4fbDFA",
  redemptionRequestId: 42n,
  agentVault: "0x1111111111111111111111111111111111111111",
  redeemer: "0x2222222222222222222222222222222222222222",
  underlyingAddress: "rExampleXrpAddress",
  paymentReference: `0x${"44".repeat(32)}`,
  valueUBA: 1_000_000n,
  feeUBA: 0n,
  firstUnderlyingBlock: 100n,
  lastUnderlyingBlock: 200n,
  lastUnderlyingTimestamp: 1_700_000_100n,
  status: "DISCOVERED" as const,
  sourceTxHash: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
};

describe("Rhyvoq SQLite persistence", () => {
  it("persists incidents and all dependent records", () => {
    const database = new RhyvoqDatabase();
    const incident = database.createIncident(incidentInput);

    expect(database.findIncident(114, incidentInput.assetManagerAddress, 42n)).toMatchObject({
      id: incident.id,
      redemptionRequestId: 42n,
      valueUBA: 1_000_000n,
    });

    const paymentCheck = database.createPaymentCheck({
      incidentId: incident.id,
      provider: "xrpl-fixture",
      matched: false,
      errorCode: "NO_MATCHING_PAYMENT",
    });
    const proofRequest = database.createProofRequest({
      incidentId: incident.id,
      attestationType: "ReferencedPaymentNonexistence",
      requestPayloadHash: "0xproof-request",
      status: "PENDING",
    });
    const execution = database.createExecution({
      incidentId: incident.id,
      executorAddress: incidentInput.redeemer,
      mode: "manual",
      status: "PREPARED",
    });

    expect(database.listPaymentChecks(incident.id)).toEqual([paymentCheck]);
    expect(database.listProofRequests(incident.id)).toEqual([proofRequest]);
    expect(database.listExecutions(incident.id)).toEqual([execution]);

    database.close();
  });

  it("enforces the incident identity and one active execution constraints", () => {
    const database = new RhyvoqDatabase();
    const incident = database.createIncident(incidentInput);

    expect(() => database.createIncident(incidentInput)).toThrow();
    database.createExecution({
      incidentId: incident.id,
      executorAddress: incidentInput.redeemer,
      mode: "manual",
      status: "PENDING",
    });
    expect(() => database.createExecution({
      incidentId: incident.id,
      executorAddress: incidentInput.redeemer,
      mode: "manual",
      status: "CONFIRMED",
    })).toThrow();

    database.close();
  });

  it("enforces foreign keys for dependent records", () => {
    const database = new RhyvoqDatabase();

    expect(() => database.createPaymentCheck({
      incidentId: 999,
      provider: "xrpl-fixture",
      matched: false,
    })).toThrow();

    database.close();
  });

  it("preserves the active execution and idempotency guards across reopen", () => {
    const directory = mkdtempSync(join(tmpdir(), "rhyvoq-database-"));
    const filename = join(directory, "rhyvoq.sqlite");
    const first = new RhyvoqDatabase(filename);
    const incident = first.createIncident(incidentInput);
    first.createExecution({
      incidentId: incident.id,
      executorAddress: incidentInput.redeemer,
      mode: "manual",
      status: "PREPARED",
    });
    const reservation = first.reserveOperation({
      operationKey: "restart-safe-operation",
      operationId: "restart-safe-id",
      operation: "/test",
      incidentId: incident.id,
      stateFrom: incident.status,
    });
    expect(reservation.created).toBe(true);
    first.close();

    const reopened = new RhyvoqDatabase(filename);
    expect(reopened.getIncidentById(incident.id).feeUBA).toBe(0n);
    expect(() => reopened.createExecution({
      incidentId: incident.id,
      executorAddress: incidentInput.redeemer,
      mode: "manual",
      status: "CONFIRMED",
    })).toThrow();
    const replay = reopened.reserveOperation({
      operationKey: "restart-safe-operation",
      operationId: "different-id",
      operation: "/test",
      incidentId: incident.id,
      stateFrom: incident.status,
    });
    expect(replay.created).toBe(false);
    expect(replay.operation.operationId).toBe("restart-safe-id");
    reopened.close();
    rmSync(directory, { recursive: true, force: true });
  });
});
