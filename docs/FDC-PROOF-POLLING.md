# FDC proof persistence and polling

The proof-state path runs after request preparation and onchain FDC submission.

- `FlareFdcDataAvailabilityProvider` polls the Coston2 DA Layer `proof-by-request-round` endpoint.
- HTTP 202, 404, 409, 425, and 429 responses remain `PENDING`; the DA layer's transient 400 `attestation request not found` response is also pending until the round is indexed.
- Confirmed responses are parsed into the full FDC proof, including `merkleProof` and response data.
- Large integer fields are parsed losslessly, including the maximum uint64 timestamp.
- Invalid proof payloads and terminal upstream errors become `FAILED`.
- `ProofStatePoller` persists status, raw proof payload, and a SHA-256 payload hash.
- Confirmed and failed records are terminal and are not polled again.

The proof record stores the voting round, submission transaction hash, server submission timestamp, onchain block timestamp, and ABI request bytes needed to resume polling after a process restart. The verifier URL and DA URL are configured separately because Flare publishes them as separate testnet services.
