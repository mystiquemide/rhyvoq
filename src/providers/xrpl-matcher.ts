import type { Hex } from "viem";
import type { XrplPayment, XrplPaymentProvider, XrplPaymentQuery } from "./xrpl.js";

export type PaymentMatchStatus =
  | "MATCHED"
  | "NO_PAYMENT"
  | "WRONG_DESTINATION"
  | "OUT_OF_RANGE"
  | "NOT_VALIDATED"
  | "NOT_SUCCESSFUL"
  | "WRONG_AMOUNT"
  | "WRONG_REFERENCE";

export interface PaymentMatchInput extends XrplPaymentQuery {
  expectedAmountDrops: bigint;
  expectedPaymentReference: Hex;
}

export interface PaymentMatchResult {
  status: PaymentMatchStatus;
  candidates: number;
  payment?: XrplPayment;
  observedAmountDrops?: bigint;
}

function normalizeReference(reference: string): string {
  if (!/^0x[0-9a-fA-F]{64}$/.test(reference)) {
    throw new Error("Payment reference must be exactly 32 bytes");
  }
  return reference.toLowerCase();
}

function matchesReference(payment: XrplPayment, expectedReference: string): boolean {
  if (payment.memos.length !== 1) {
    return false;
  }
  const memoData = payment.memos[0]?.memoData;
  if (memoData === null) {
    return false;
  }
  const normalizedMemoData = memoData.replace(/^0x/i, "");
  return /^[0-9a-fA-F]{64}$/.test(normalizedMemoData)
    && `0x${normalizedMemoData.toLowerCase()}` === expectedReference;
}

function evaluatePayment(
  payment: XrplPayment,
  input: PaymentMatchInput,
  expectedReference: string,
): PaymentMatchStatus {
  if (payment.destination !== input.destination) {
    return "WRONG_DESTINATION";
  }
  if (payment.ledgerIndex < input.ledgerIndexMin || payment.ledgerIndex > input.ledgerIndexMax) {
    return "OUT_OF_RANGE";
  }
  if (!payment.validated) {
    return "NOT_VALIDATED";
  }
  if (payment.transactionResult !== "tesSUCCESS") {
    return "NOT_SUCCESSFUL";
  }

  const deliveredAmount = payment.deliveredAmountDrops ?? payment.amountDrops;
  if (deliveredAmount !== input.expectedAmountDrops) {
    return "WRONG_AMOUNT";
  }
  if (!matchesReference(payment, expectedReference)) {
    return "WRONG_REFERENCE";
  }
  return "MATCHED";
}

export function matchXrplPayments(
  payments: XrplPayment[],
  input: PaymentMatchInput,
): PaymentMatchResult {
  if (input.ledgerIndexMin > input.ledgerIndexMax) {
    throw new Error("Payment ledgerIndexMin must be less than or equal to ledgerIndexMax");
  }
  if (input.expectedAmountDrops < 0n) {
    throw new Error("Expected XRP amount must not be negative");
  }
  const expectedReference = normalizeReference(input.expectedPaymentReference);
  if (payments.length === 0) {
    return { status: "NO_PAYMENT", candidates: 0 };
  }

  let firstFailure: PaymentMatchStatus | undefined;
  let firstObservedAmount: bigint | undefined;
  for (const payment of payments) {
    const status = evaluatePayment(payment, input, expectedReference);
    if (status === "MATCHED") {
      return { status, candidates: payments.length, payment };
    }
    if (!firstFailure) {
      firstFailure = status;
      firstObservedAmount = payment.deliveredAmountDrops ?? payment.amountDrops;
    }
  }

  return {
    status: firstFailure ?? "NO_PAYMENT",
    candidates: payments.length,
    observedAmountDrops: firstObservedAmount,
  };
}

export async function findMatchingXrplPayment(
  provider: XrplPaymentProvider,
  input: PaymentMatchInput,
): Promise<PaymentMatchResult> {
  const payments = await provider.listPayments({
    destination: input.destination,
    ledgerIndexMin: input.ledgerIndexMin,
    ledgerIndexMax: input.ledgerIndexMax,
  });
  return matchXrplPayments(payments, input);
}
