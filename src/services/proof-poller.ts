import { createHash } from "node:crypto";
import type { Hex } from "viem";
import { redemptionPaymentAmount } from "../domain/redemption-amount.js";
import { hashXrplAddress } from "../domain/xrpl-address.js";
import {
  RhyvoqDatabase,
  type ProofRequestRecord,
} from "../storage/database.js";
import type { FdcProofProvider } from "../providers/fdc-proof.js";

function hashPayload(payload: string): string {
  return `0x${createHash("sha256").update(payload).digest("hex")}`;
}

export class ProofStatePoller {
  constructor(
    private readonly database: RhyvoqDatabase,
    private readonly provider: FdcProofProvider,
  ) {}

  async poll(proofRequestId: number): Promise<ProofRequestRecord> {
    const request = this.database.getProofRequestById(proofRequestId);
    if (request.status === "CONFIRMED" || request.status === "FAILED") {
      return request;
    }
    if (request.votingRoundId === null || request.requestBytes === null) {
      return this.database.updateProofRequest(proofRequestId, { status: "FAILED" });
    }

    const result = await this.provider.pollReferencedPaymentNonexistence({
      votingRoundId: request.votingRoundId,
      requestBytes: request.requestBytes as Hex,
    });
    if (result.status === "PENDING") {
      return this.database.updateProofRequest(proofRequestId, { status: "PENDING" });
    }
    if (result.status === "FAILED") {
      return this.database.updateProofRequest(proofRequestId, { status: "FAILED" });
    }

    const incident = this.database.getIncidentById(request.incidentId);
    const requestBody = result.proof.data.requestBody;
    const expectedAmount = redemptionPaymentAmount(incident.valueUBA, incident.feeUBA);
    const expectedDestinationAddressHash = hashXrplAddress(incident.underlyingAddress);
    const valid = requestBody.minimalBlockNumber === incident.firstUnderlyingBlock
      && requestBody.deadlineBlockNumber === incident.lastUnderlyingBlock
      && requestBody.deadlineTimestamp === incident.lastUnderlyingTimestamp
      && requestBody.amount === expectedAmount
      && requestBody.destinationAddressHash.toLowerCase() === expectedDestinationAddressHash.toLowerCase()
      && requestBody.standardPaymentReference.toLowerCase() === incident.paymentReference.toLowerCase()
      && !requestBody.checkSourceAddresses
      && requestBody.sourceAddressesRoot.toLowerCase() === `0x${"00".repeat(32)}`;
    if (!valid) {
      return this.database.updateProofRequest(proofRequestId, { status: "FAILED" });
    }

    return this.database.updateProofRequest(proofRequestId, {
      status: "CONFIRMED",
      proofPayloadHash: hashPayload(result.rawPayload),
      proofPayload: result.rawPayload,
    });
  }
}
