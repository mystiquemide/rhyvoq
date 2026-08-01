import { describe, expect, it } from "vitest";
import { FlareFdcVerifierProvider, type ReferencedPaymentNonexistenceRequestBody } from "../src/providers/fdc.js";

const requestBody: ReferencedPaymentNonexistenceRequestBody = {
  minimalBlockNumber: 100n,
  deadlineBlockNumber: 200n,
  deadlineTimestamp: 1_700_000_100n,
  destinationAddressHash: `0x${"33".repeat(32)}`,
  amount: 1_000_000n,
  standardPaymentReference: `0x${"44".repeat(32)}`,
  checkSourceAddresses: false,
  sourceAddressesRoot: `0x${"00".repeat(32)}`,
};

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("Flare FDC verifier provider", () => {
  it("creates a valid ReferencedPaymentNonexistence request with exact fields", async () => {
    let request: { attestationType: string; sourceId: string; requestBody: Record<string, unknown> } | undefined;
    const provider = new FlareFdcVerifierProvider("https://fdc.example/", "test-key", async (_input, init) => {
      request = JSON.parse(String(init?.body)) as typeof request;
      return response({ status: "VALID", abiEncodedRequest: "0x1234" });
    });

    const result = await provider.prepareReferencedPaymentNonexistence(requestBody);

    expect(request).toMatchObject({
      attestationType: "0x5265666572656e6365645061796d656e744e6f6e6578697374656e6365000000",
      sourceId: "0x7465737458525000000000000000000000000000000000000000000000000000",
      requestBody: {
        minimalBlockNumber: "100",
        deadlineBlockNumber: "200",
        deadlineTimestamp: "1700000100",
        destinationAddressHash: requestBody.destinationAddressHash,
        amount: "1000000",
        standardPaymentReference: requestBody.standardPaymentReference,
        checkSourceAddresses: false,
        sourceAddressesRoot: `0x${"00".repeat(32)}`,
      },
    });
    expect(result).toMatchObject({ status: "VALID", abiEncodedRequest: "0x1234" });
  });

  it("rejects invalid XRP request fields before making a network call", async () => {
    let called = false;
    const provider = new FlareFdcVerifierProvider("https://fdc.example", "test-key", async () => {
      called = true;
      return response({ status: "VALID", abiEncodedRequest: "0x1234" });
    });

    await expect(provider.prepareReferencedPaymentNonexistence({
      ...requestBody,
      standardPaymentReference: `0x${"00".repeat(32)}`,
    })).rejects.toThrow("must not be zero");
    await expect(provider.prepareReferencedPaymentNonexistence({
      ...requestBody,
      checkSourceAddresses: true,
    })).rejects.toThrow("disable source-address checks");
    expect(called).toBe(false);
  });

  it("surfaces verifier rejection and malformed responses", async () => {
    const rejected = new FlareFdcVerifierProvider("https://fdc.example", "test-key", async () => response({ status: "INVALID" }));
    await expect(rejected.prepareReferencedPaymentNonexistence(requestBody)).rejects.toThrow("rejected request");

    const malformed = new FlareFdcVerifierProvider("https://fdc.example", "test-key", async () => response({ status: "VALID" }));
    await expect(malformed.prepareReferencedPaymentNonexistence(requestBody)).rejects.toThrow("invalid abiEncodedRequest");
  });

  it("rejects a verifier HTTP error", async () => {
    const provider = new FlareFdcVerifierProvider("https://fdc.example", "test-key", async () => response({}, 503));
    await expect(provider.prepareReferencedPaymentNonexistence(requestBody)).rejects.toThrow("HTTP error 503");
  });
});
