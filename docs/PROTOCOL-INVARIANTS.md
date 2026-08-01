# Protocol state invariants

Task 9 adds a pure guard before any future transaction execution.

The guard requires:

- Coston2 chain ID `114`.
- The verified Coston2 FXRP Asset Manager target.
- A request ID matching the read onchain state.
- An `ACTIVE` redemption request.
- Proof request fields matching the expected payment window, amount, destination hash, and payment reference.
- XRP proof settings with source-address checks disabled and a zero source-address root.
- An FDC response whose overflow block and timestamp are both after the redemption deadlines.
- Execution status `NOT_STARTED`, preventing duplicate submission.

The guard is deterministic and side-effect free. It does not sign or broadcast transactions.
