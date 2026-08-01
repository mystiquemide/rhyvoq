import { describe, expect, it } from "vitest";
import { classifyRedemptionDeadline, type RedemptionDeadlineInput } from "../src/domain/deadlines.js";

const base: RedemptionDeadlineInput = {
  firstUnderlyingBlock: 100n,
  lastUnderlyingBlock: 200n,
  lastUnderlyingTimestamp: 1_700_000_100n,
  currentUnderlyingBlock: 150n,
  currentUnderlyingTimestamp: 1_700_000_050n,
};

describe("redemption deadline classification", () => {
  it("keeps a request open before either deadline", () => {
    expect(classifyRedemptionDeadline(base)).toEqual({
      status: "PAYMENT_WINDOW_OPEN",
      blockDeadlinePassed: false,
      timestampDeadlinePassed: false,
    });
  });

  it("treats exact deadline equality as still open", () => {
    expect(classifyRedemptionDeadline({
      ...base,
      currentUnderlyingBlock: 200n,
      currentUnderlyingTimestamp: 1_700_000_100n,
    })).toEqual({
      status: "PAYMENT_WINDOW_OPEN",
      blockDeadlinePassed: false,
      timestampDeadlinePassed: false,
    });
  });

  it("keeps the request open when only one deadline has passed", () => {
    expect(classifyRedemptionDeadline({ ...base, currentUnderlyingBlock: 201n }))
      .toMatchObject({ status: "PAYMENT_WINDOW_OPEN", blockDeadlinePassed: true, timestampDeadlinePassed: false });
    expect(classifyRedemptionDeadline({
      ...base,
      currentUnderlyingTimestamp: 1_700_000_101n,
    })).toMatchObject({ status: "PAYMENT_WINDOW_OPEN", blockDeadlinePassed: false, timestampDeadlinePassed: true });
  });

  it("marks a request eligible only after both deadlines pass", () => {
    expect(classifyRedemptionDeadline({
      ...base,
      currentUnderlyingBlock: 201n,
      currentUnderlyingTimestamp: 1_700_000_101n,
    })).toEqual({
      status: "ELIGIBLE_FOR_PROOF",
      blockDeadlinePassed: true,
      timestampDeadlinePassed: true,
    });
  });

  it("rejects invalid windows and negative values", () => {
    expect(classifyRedemptionDeadline({ ...base, firstUnderlyingBlock: 201n }))
      .toMatchObject({ status: "INVALID_DATA" });
    expect(classifyRedemptionDeadline({ ...base, lastUnderlyingTimestamp: -1n }))
      .toMatchObject({ status: "INVALID_DATA" });
  });
});
