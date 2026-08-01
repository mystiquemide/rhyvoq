# Redemption payment amount semantics

Rhyvoq stores both `valueUBA` and `feeUBA` from the `RedemptionRequested` event. The amount used for XRPL matching and the FDC `ReferencedPaymentNonexistence` request is:

```text
requiredPaymentAmount = valueUBA - feeUBA
```

The choice follows the current Flare FAssets protocol implementation and redemption specification. The official FAssets test helper subtracts `request.feeUBA` before making the underlying payment and before preparing the referenced-payment-nonexistence proof. The redemption guide also describes the amount to pay as the redemption value after the fee is removed.

Primary references:

- [Flare FAssets redemption guide](https://dev.flare.network/fassets/redemption)
- [Flare FAssets redemption specification](https://github.com/flare-foundation/fassets/blob/main/docs/specs/Redemption.md)
- [Flare FAssets payment execution helper](https://github.com/flare-foundation/fassets/blob/main/lib/test-utils/actors/Agent.ts)
- [Flare FDC referenced payment non-existence attestation](https://dev.flare.network/fdc/attestation-types/referenced-payment-nonexistence)

One Flare developer page currently describes the FDC request amount using `valueUBA` in its example. The implementation and redemption specification use the net amount, so Rhyvoq follows the executable protocol path and keeps this decision documented until the documentation discrepancy is resolved upstream.

The destination hash is derived from the persisted XRPL payment address with the same UTF-8 string keccak operation used by the FAssets test utilities. Callers cannot replace it with a self-supplied proof value.
