import { describe, expect, it } from "vitest";
import { redemptionPaymentAmount } from "../src/domain/redemption-amount.js";

describe("redemption payment amount", () => {
  it("subtracts the protocol fee from the redemption value", () => {
    expect(redemptionPaymentAmount(1_000_000n, 10_000n)).toBe(990_000n);
    expect(redemptionPaymentAmount(1_000_000n, 0n)).toBe(1_000_000n);
  });

  it("rejects an invalid fee", () => {
    expect(() => redemptionPaymentAmount(10n, 11n)).toThrow("cannot exceed");
  });
});
