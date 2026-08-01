import { describe, expect, it } from "vitest";
import type { Hex } from "viem";
import { findMatchingXrplPayment, matchXrplPayments, type PaymentMatchInput } from "../src/providers/xrpl-matcher.js";
import type { XrplPayment, XrplPaymentProvider } from "../src/providers/xrpl.js";

const destination = "rDestination";
const expectedReference = `0x${"44".repeat(32)}` as Hex;

const payment: XrplPayment = {
  hash: "A".repeat(64),
  ledgerIndex: 100,
  destination,
  amountDrops: 1_100_000n,
  deliveredAmountDrops: 1_000_000n,
  transactionResult: "tesSUCCESS",
  validated: true,
  memos: [{ memoData: "44".repeat(32), memoType: null, memoFormat: null }],
};

const input: PaymentMatchInput = {
  destination,
  ledgerIndexMin: 100,
  ledgerIndexMax: 200,
  expectedAmountDrops: 1_000_000n,
  expectedPaymentReference: expectedReference,
};

describe("XRPL payment matcher", () => {
  it("matches destination, range, delivered XRP amount, success, validation, and reference", () => {
    expect(matchXrplPayments([payment], input)).toMatchObject({
      status: "MATCHED",
      candidates: 1,
      payment,
    });
  });

  it("rejects a wrong destination", () => {
    expect(matchXrplPayments([{ ...payment, destination: "rWrongDestination" }], input).status)
      .toBe("WRONG_DESTINATION");
  });

  it("rejects a wrong delivered amount", () => {
    expect(matchXrplPayments([{ ...payment, deliveredAmountDrops: 999n }], input).status)
      .toBe("WRONG_AMOUNT");
  });

  it("rejects a wrong or malformed payment reference", () => {
    expect(matchXrplPayments([{ ...payment, memos: [{ memoData: "55".repeat(32), memoType: null, memoFormat: null }] }], input).status)
      .toBe("WRONG_REFERENCE");
    expect(() => matchXrplPayments([payment], {
      ...input,
      expectedPaymentReference: "0x1234" as Hex,
    })).toThrow("exactly 32 bytes");
  });

  it("returns no payment when the provider returns no candidates", () => {
    expect(matchXrplPayments([], input)).toEqual({ status: "NO_PAYMENT", candidates: 0 });
  });

  it("queries the provider with the requested range before matching", async () => {
    let query: unknown;
    const provider: XrplPaymentProvider = {
      async listPayments(received) {
        query = received;
        return [payment];
      },
    };

    await expect(findMatchingXrplPayment(provider, input)).resolves.toMatchObject({ status: "MATCHED" });
    expect(query).toEqual({ destination, ledgerIndexMin: 100, ledgerIndexMax: 200 });
  });
});
