import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { FdcProofProvider } from "../src/providers/fdc-proof.js";
import { ProofStatePoller } from "../src/services/proof-poller.js";
import type { ReferencedPaymentNonexistenceProof } from "../src/protocol/default-transaction.js";
import { hashXrplAddress } from "../src/domain/xrpl-address.js";
import { RhyvoqDatabase } from "../src/storage/database.js";

const proof: ReferencedPaymentNonexistenceProof = {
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
      destinationAddressHash: hashXrplAddress("rExampleXrpAddress"),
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
  },
};

describe("proof state persistence and polling", () => {
  it("persists confirmed proof state across database reopen", async () => {
    const directory = mkdtempSync(join(tmpdir(), "rhyvoq-proof-"));
    const filename = join(directory, "rhyvoq.sqlite");
    let calls = 0;
    const provider: FdcProofProvider = {
      async pollReferencedPaymentNonexistence() {
        calls += 1;
        return {
          status: "CONFIRMED" as const,
          proof,
          rawPayload: "{\"proof\":true}",
        };
      },
    };

    const firstDatabase = new RhyvoqDatabase(filename);
    const incident = firstDatabase.createIncident({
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
      status: "ELIGIBLE_FOR_PROOF",
    });
    const request = firstDatabase.createProofRequest({
      incidentId: incident.id,
      attestationType: "ReferencedPaymentNonexistence",
      requestPayloadHash: "0xrequest-hash",
      votingRoundId: 10n,
      requestBytes: "0x1234",
      status: "PENDING",
    });
    const confirmed = await new ProofStatePoller(firstDatabase, provider).poll(request.id);
    expect(confirmed.status).toBe("CONFIRMED");
    expect(confirmed.proofPayloadHash).toMatch(/^0x[0-9a-f]{64}$/);
    firstDatabase.close();

    const reopened = new RhyvoqDatabase(filename);
    const persisted = reopened.getProofRequestById(request.id);
    expect(persisted).toMatchObject({
      status: "CONFIRMED",
      votingRoundId: 10n,
      requestBytes: "0x1234",
      proofPayload: "{\"proof\":true}",
    });
    const terminal = await new ProofStatePoller(reopened, provider).poll(request.id);
    expect(terminal.status).toBe("CONFIRMED");
    expect(calls).toBe(1);
    reopened.close();
    rmSync(directory, { recursive: true, force: true });
  });

  it("rejects a confirmed proof whose request body does not match the incident", async () => {
    const database = new RhyvoqDatabase();
    const incident = database.createIncident({
      chainId: 114,
      assetManagerAddress: "0xc1Ca88b937d0b528842F95d5731ffB586f4fbDFA",
      redemptionRequestId: 43n,
      agentVault: "0x1111111111111111111111111111111111111111",
      redeemer: "0x2222222222222222222222222222222222222222",
      underlyingAddress: "rExampleXrpAddress",
      paymentReference: `0x${"44".repeat(32)}`,
      valueUBA: 1_000_000n,
      feeUBA: 0n,
      firstUnderlyingBlock: 100n,
      lastUnderlyingBlock: 200n,
      lastUnderlyingTimestamp: 1_700_000_100n,
      status: "ELIGIBLE_FOR_PROOF",
    });
    const request = database.createProofRequest({
      incidentId: incident.id,
      attestationType: "ReferencedPaymentNonexistence",
      requestPayloadHash: "0xrequest-hash",
      votingRoundId: 10n,
      requestBytes: "0x1234",
      status: "PENDING",
    });
    const provider: FdcProofProvider = {
      async pollReferencedPaymentNonexistence() {
        return {
          status: "CONFIRMED" as const,
          proof: {
            ...proof,
            data: {
              ...proof.data,
              requestBody: { ...proof.data.requestBody, amount: 999_999n },
            },
          },
          rawPayload: "{\"proof\":true}",
        };
      },
    };

    const rejected = await new ProofStatePoller(database, provider).poll(request.id);
    expect(rejected.status).toBe("FAILED");
    expect(rejected.proofPayload).toBeNull();
    database.close();
  });
});
