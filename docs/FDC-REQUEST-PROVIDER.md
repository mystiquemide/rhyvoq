# FDC request provider

Task 15 adds a typed provider for the Flare-hosted testnet verifier endpoint for `ReferencedPaymentNonexistence`.

It validates the XRP request body, encodes the official `ReferencedPaymentNonexistence` and `testXRP` identifiers, converts integer fields to the verifier's decimal-string JSON format, and returns the verifier's `abiEncodedRequest`.

The provider prepares the request only. It does not submit `FdcHub.requestAttestation`, pay the request fee, poll voting rounds, or retrieve a proof. Those actions remain separate so the backend can persist and reconcile each state.

The endpoint and request shape follow Flare's [FDC by hand guide](https://dev.flare.network/fdc/guides/fdc-by-hand) and [ReferencedPaymentNonexistence reference](https://dev.flare.network/fdc/attestation-types/referenced-payment-nonexistence).
