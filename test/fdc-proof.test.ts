import { describe, expect, it } from "vitest";
import { FlareFdcDataAvailabilityProvider } from "../src/providers/fdc-proof.js";

const rawConfirmedPayload = `{"response":{"attestationType":"0x${"11".repeat(32)}","sourceId":"0x${"22".repeat(32)}","votingRound":10,"lowestUsedTimestamp":18446744073709551615,"requestBody":{"minimalBlockNumber":100,"deadlineBlockNumber":200,"deadlineTimestamp":1700000100,"destinationAddressHash":"0x${"33".repeat(32)}","amount":1000000,"standardPaymentReference":"0x${"44".repeat(32)}","checkSourceAddresses":false,"sourceAddressesRoot":"0x${"00".repeat(32)}"},"responseBody":{"minimalBlockTimestamp":1700000010,"firstOverflowBlockNumber":201,"firstOverflowBlockTimestamp":1700000110}},"proof":["0x${"55".repeat(32)}"]}`;

function response(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("FDC proof polling provider", () => {
  it("parses a confirmed proof without losing uint64 precision", async () => {
    const provider = new FlareFdcDataAvailabilityProvider("https://da.example/", "test-key", async (_input, init) => {
      expect(JSON.parse(String(init?.body))).toEqual({ votingRoundId: 10, requestBytes: "0x1234" });
      return response(rawConfirmedPayload);
    });

    const result = await provider.pollReferencedPaymentNonexistence({
      votingRoundId: 10n,
      requestBytes: "0x1234",
    });

    expect(result.status).toBe("CONFIRMED");
    if (result.status !== "CONFIRMED") return;
    expect(result.proof.merkleProof).toHaveLength(1);
    expect(result.proof.data.lowestUsedTimestamp).toBe(18446744073709551615n);
    expect(result.rawPayload).toBe(rawConfirmedPayload);
  });

  it("returns pending for an unavailable proof", async () => {
    const provider = new FlareFdcDataAvailabilityProvider("https://da.example", "test-key", async () => response("", 202));
    await expect(provider.pollReferencedPaymentNonexistence({ votingRoundId: 10n, requestBytes: "0x1234" }))
      .resolves.toMatchObject({ status: "PENDING" });
  });

  it("keeps a recent request pending when the DA layer has not indexed it", async () => {
    const provider = new FlareFdcDataAvailabilityProvider(
      "https://da.example",
      "test-key",
      async () => response('{"error":"attestation request not found"}', 400),
    );
    await expect(provider.pollReferencedPaymentNonexistence({ votingRoundId: 10n, requestBytes: "0x1234" }))
      .resolves.toMatchObject({ status: "PENDING" });
  });

  it("returns failed for malformed or server-error responses", async () => {
    const malformed = new FlareFdcDataAvailabilityProvider("https://da.example", "test-key", async () => response("not-json"));
    await expect(malformed.pollReferencedPaymentNonexistence({ votingRoundId: 10n, requestBytes: "0x1234" }))
      .resolves.toMatchObject({ status: "FAILED", errorCode: "INVALID_JSON" });

    const serverError = new FlareFdcDataAvailabilityProvider("https://da.example", "test-key", async () => response("upstream", 500));
    await expect(serverError.pollReferencedPaymentNonexistence({ votingRoundId: 10n, requestBytes: "0x1234" }))
      .resolves.toMatchObject({ status: "FAILED", errorCode: "HTTP_500" });
  });
});
