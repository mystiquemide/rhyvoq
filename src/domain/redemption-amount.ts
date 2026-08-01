export function redemptionPaymentAmount(valueUBA: bigint, feeUBA: bigint): bigint {
  if (valueUBA < 0n || feeUBA < 0n) {
    throw new Error("Redemption value and fee must be non-negative");
  }
  if (feeUBA > valueUBA) {
    throw new Error("Redemption fee cannot exceed the redemption value");
  }
  return valueUBA - feeUBA;
}
