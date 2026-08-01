import type { IncidentStatus } from "../storage/database.js";

export interface RedemptionDeadlineInput {
  firstUnderlyingBlock: bigint;
  lastUnderlyingBlock: bigint;
  lastUnderlyingTimestamp: bigint;
  currentUnderlyingBlock: bigint;
  currentUnderlyingTimestamp: bigint;
}

export type DeadlineStatus = Extract<IncidentStatus, "INVALID_DATA" | "PAYMENT_WINDOW_OPEN" | "ELIGIBLE_FOR_PROOF">;

export interface RedemptionDeadlineResult {
  status: DeadlineStatus;
  blockDeadlinePassed: boolean;
  timestampDeadlinePassed: boolean;
}

export function classifyRedemptionDeadline(
  input: RedemptionDeadlineInput,
): RedemptionDeadlineResult {
  const invalid = [
    input.firstUnderlyingBlock,
    input.lastUnderlyingBlock,
    input.lastUnderlyingTimestamp,
    input.currentUnderlyingBlock,
    input.currentUnderlyingTimestamp,
  ].some((value) => value < 0n);

  if (invalid || input.firstUnderlyingBlock > input.lastUnderlyingBlock) {
    return {
      status: "INVALID_DATA",
      blockDeadlinePassed: false,
      timestampDeadlinePassed: false,
    };
  }

  const blockDeadlinePassed = input.currentUnderlyingBlock > input.lastUnderlyingBlock;
  const timestampDeadlinePassed = input.currentUnderlyingTimestamp > input.lastUnderlyingTimestamp;

  return {
    status: blockDeadlinePassed && timestampDeadlinePassed
      ? "ELIGIBLE_FOR_PROOF"
      : "PAYMENT_WINDOW_OPEN",
    blockDeadlinePassed,
    timestampDeadlinePassed,
  };
}
