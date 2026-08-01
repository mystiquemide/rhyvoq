# FDC request provider

Task 15 adds a typed provider for the Flare-hosted testnet verifier endpoint for `ReferencedPaymentNonexistence`.

It validates the XRP request body, encodes the official `ReferencedPaymentNonexistence` and `testXRP` identifiers, converts integer fields to the verifier's decimal-string JSON format, and returns the verifier's `abiEncodedRequest`.

`POST /incidents/:id/proof-submit` now takes the persisted ABI request, resolves the live Coston2 FDC Hub, fee configuration, and Relay addresses from Flare's Contract Registry, reads the request fee, submits `FdcHub.requestAttestation`, waits for the receipt, and records the transaction hash, block timestamp, fee, and voting round. The submission result is labelled `SUBMITTED`; the proof remains `PENDING` until the DA layer returns a confirmed proof. The route is separate from preparation so an operator can inspect the encoded request before broadcasting it.

The verifier endpoint and request shape follow Flare's [FDC by hand guide](https://dev.flare.network/fdc/guides/fdc-by-hand) and [ReferencedPaymentNonexistence reference](https://dev.flare.network/fdc/attestation-types/referenced-payment-nonexistence). Submission uses the official [`IFdcHub`](https://github.com/flare-foundation/flare-foundry-periphery-package/blob/main/src/flare/IFdcHub.sol), [`IFdcRequestFeeConfigurations`](https://github.com/flare-foundation/flare-foundry-periphery-package/blob/main/src/flare/IFdcRequestFeeConfigurations.sol), and Coston2 Contract Registry interfaces.
