import type { Address } from "viem";
import { COSTON2_CHAIN_ID } from "../network.js";
import {
  FXRP_ASSET_MANAGER_COSTON2,
} from "../protocol/fxrp.js";
import type { RedemptionRequestedEvent } from "../protocol/asset-manager-reader.js";
import {
  RhyvoqDatabase,
  type IncidentRecord,
} from "../storage/database.js";

export interface RedemptionEventReader {
  getRedemptionRequestedEvents(fromBlock: bigint, toBlock: bigint): Promise<RedemptionRequestedEvent[]>;
}

export interface IngestionResult {
  created: number;
  skipped: number;
  incidents: IncidentRecord[];
}

export class RedemptionIngestor {
  constructor(
    private readonly database: RhyvoqDatabase,
    private readonly reader: RedemptionEventReader,
    private readonly chainId = COSTON2_CHAIN_ID,
    private readonly assetManager: Address = FXRP_ASSET_MANAGER_COSTON2,
  ) {}

  async ingest(fromBlock: bigint, toBlock: bigint): Promise<IngestionResult> {
    const events = await this.reader.getRedemptionRequestedEvents(fromBlock, toBlock);
    const incidents: IncidentRecord[] = [];
    let created = 0;
    let skipped = 0;

    for (const event of events) {
      const result = this.ingestEvent(event);
      incidents.push(result.incident);
      if (result.created) {
        created += 1;
      } else {
        skipped += 1;
      }
    }

    return { created, skipped, incidents };
  }

  private ingestEvent(event: RedemptionRequestedEvent): { incident: IncidentRecord; created: boolean } {
    const existing = this.database.findIncident(this.chainId, this.assetManager, event.requestId);
    if (existing) {
      return { incident: existing, created: false };
    }

    try {
      const incident = this.database.createIncident({
        chainId: this.chainId,
        assetManagerAddress: this.assetManager,
        redemptionRequestId: event.requestId,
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
      return { incident, created: true };
    } catch (error) {
      const concurrent = this.database.findIncident(this.chainId, this.assetManager, event.requestId);
      if (concurrent) {
        return { incident: concurrent, created: false };
      }
      throw error;
    }
  }
}
