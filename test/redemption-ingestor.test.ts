import { describe, expect, it } from "vitest";
import type { Address, Hex } from "viem";
import { FXRP_ASSET_MANAGER_COSTON2 } from "../src/protocol/fxrp.js";
import { RedemptionIngestor, type RedemptionEventReader } from "../src/ingestion/redemption-ingestor.js";
import type { RedemptionRequestedEvent } from "../src/protocol/asset-manager-reader.js";
import { RhyvoqDatabase } from "../src/storage/database.js";

const event: RedemptionRequestedEvent = {
  agentVault: "0x1111111111111111111111111111111111111111" as Address,
  redeemer: "0x2222222222222222222222222222222222222222" as Address,
  requestId: 42n,
  paymentAddress: "rExampleXrpAddress",
  valueUBA: 1_000_000n,
  feeUBA: 10_000n,
  firstUnderlyingBlock: 100n,
  lastUnderlyingBlock: 200n,
  lastUnderlyingTimestamp: 1_700_000_100n,
  paymentReference: `0x${"44".repeat(32)}` as Hex,
  executor: "0x3333333333333333333333333333333333333333" as Address,
  executorFeeNatWei: 0n,
  blockNumber: 500n,
  transactionHash: `0x${"aa".repeat(32)}` as Hex,
  logIndex: 0,
};

class FixtureReader implements RedemptionEventReader {
  constructor(private readonly events: RedemptionRequestedEvent[]) {}

  async getRedemptionRequestedEvents(): Promise<RedemptionRequestedEvent[]> {
    return this.events;
  }
}

describe("redemption event ingestion", () => {
  it("maps a RedemptionRequested event into one complete incident", async () => {
    const database = new RhyvoqDatabase();
    const ingestor = new RedemptionIngestor(database, new FixtureReader([event]));

    const result = await ingestor.ingest(500n, 500n);
    const incident = result.incidents[0];

    expect(result.created).toBe(1);
    expect(result.skipped).toBe(0);
    expect(incident).toMatchObject({
      chainId: 114,
      assetManagerAddress: FXRP_ASSET_MANAGER_COSTON2,
      redemptionRequestId: 42n,
      agentVault: event.agentVault,
      redeemer: event.redeemer,
      underlyingAddress: event.paymentAddress,
      paymentReference: event.paymentReference,
      valueUBA: event.valueUBA,
      feeUBA: event.feeUBA,
      firstUnderlyingBlock: event.firstUnderlyingBlock,
      lastUnderlyingBlock: event.lastUnderlyingBlock,
      lastUnderlyingTimestamp: event.lastUnderlyingTimestamp,
      status: "DISCOVERED",
      sourceTxHash: event.transactionHash,
    });

    database.close();
  });

  it("is idempotent for duplicate logs and repeated scans", async () => {
    const database = new RhyvoqDatabase();
    const reader = new FixtureReader([event, event]);
    const ingestor = new RedemptionIngestor(database, reader);

    const first = await ingestor.ingest(500n, 500n);
    const second = await ingestor.ingest(500n, 500n);

    expect(first).toMatchObject({ created: 1, skipped: 1 });
    expect(second).toMatchObject({ created: 0, skipped: 2 });
    expect(database.findIncident(114, FXRP_ASSET_MANAGER_COSTON2, 42n)?.id)
      .toBe(first.incidents[0]?.id);

    database.close();
  });
});
