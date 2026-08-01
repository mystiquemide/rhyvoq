# FDC proof persistence and polling

Task 16 adds the proof-state path after request preparation.

- `FlareFdcDataAvailabilityProvider` polls the Coston2 DA Layer `proof-by-request-round` endpoint.
- HTTP 202, 404, 409, 425, and 429 responses remain `PENDING`.
- Confirmed responses are parsed into the full FDC proof, including `merkleProof` and response data.
- Large integer fields are parsed losslessly, including the maximum uint64 timestamp.
- Invalid proof payloads and terminal upstream errors become `FAILED`.
- `ProofStatePoller` persists status, raw proof payload, and a SHA-256 payload hash.
- Confirmed and failed records are terminal and are not polled again.

The proof record stores the voting round and ABI request bytes needed to resume polling after a process restart. The provider does not submit the FDC request or pay its fee.
