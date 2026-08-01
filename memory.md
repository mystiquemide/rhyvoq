# Project Memory

## PROJECT OVERVIEW

Working name: Rhyvoq  
Product: FXRP redemption failure recovery operator  
Hackathon: Flare Summer Signal  
Track: Interoperable Asset Products  
Target network: Coston2  
Deadline: August 14, 2026 at 20:59 UTC, based on the supplied hackathon brief  
Current stage: Backend remediation and live Coston2 smoke phase
Repository: https://github.com/mystiquemide/rhyvoq

Rhyvoq monitors FXRP redemption requests, checks the payment window and XRP payment reference, prepares the FDC `ReferencedPaymentNonexistence` proof, and submits the documented `redemptionPaymentDefault` action for an authorized operator.

Official reference: https://dev.flare.network/fassets/developer-guides/fassets-redemption-default

The project name is provisional. Naming research found Rhyvoq provisionally clean across exact web, company, product, GitHub, social, trademark, and common deployment namespace checks. Final naming validation has not been run.

## ACTIVE WORK

- Backend-first implementation is wired and under audit remediation.
- Frontend remains deferred until the backend has live provider evidence.
- No contracts have been deployed by Rhyvoq.
- No wallet keys or external credentials are stored in the repository.
- No production deployment is authorized.

Critical unknowns:

- Live FDC attestation request and proof retrieval flow.
- Availability of a controlled failed-redemption fixture.
- Operator approval versus autonomous execution.

## SESSION LOG

### 2026-08-01

- Selected FXRP redemption recovery as the current Flare hackathon product direction.
- Completed hackathon gap review and win plan.
- Verified the official Flare redemption-default workflow in the developer documentation.
- Confirmed the documented event fields, dual block and timestamp deadlines, XRP payment reference check, FDC non-payment proof, and `redemptionPaymentDefault` action.
- Created the project directory at `/root/projects/rhyvoq`.
- Created the Phase 1 PRD at `docs/PRD.md`.
- Created this memory file.
- Master Forge is paused at the Phase 1 approval gate.

## CHECKPOINT LOGGING

After each completed milestone, run:

`./scripts/log-milestone.sh "Milestone title" "What changed and how it was verified"`

Then commit and push the updated repository. Each checkpoint must include its validation result. A written change without a test result is not considered complete.

### 2026-08-01 13:57 UTC | Repository checkpoint

Private GitHub repository setup files added. Backend work is intentionally pending architecture and contract verification.

### 2026-08-01 13:59 UTC | Planning checkpoint

Architecture, deferred frontend design, and backend-first task plan added. No application code written. Validation: shell logger executed successfully.

### 2026-08-01 14:01 UTC | Toolchain verification

Task 2 passed. Node v22.23.0, npm 10.9.8, pnpm 11.8.0, curl 8.5.0, Docker 29.1.3, GitHub CLI 2.45.0, and Git 2.43.0 verified. Worktree was clean before the checkpoint.

### 2026-08-01 14:03 UTC | Backend foundation

Task 3 passed. Fastify TypeScript service created with GET /health. pnpm build passed, Vitest health test passed, and curl against the live server returned status ok with chain ID 114.

### 2026-08-01 14:06 UTC | Environment validation

Task 4 passed. Unsafe operator-key mode rejects missing credentials without exposing values. Runtime config strips FDC and operator secrets. pnpm build, four Vitest tests, and curl startup checks passed.

### 2026-08-01 14:08 UTC | Coston2 network verification

Task 5 passed. Live RPC returned chain ID 114. pnpm verify:network passed, wrong chain configuration was rejected, server startup verified configured Coston2 RPC, and curl health returned the verified network.

### 2026-08-01 | FXRP contract verification

Task 6 verifies the official Coston2 FXRP Asset Manager, FTestXRP token, Asset Manager Controller, read functions, and `RedemptionRequested` plus `RedemptionDefault` event ABI. The next task is the typed Asset Manager read adapter. The address guide's Contract Registry recommendation remains the production integration path.

### 2026-08-01 | Asset Manager read adapter

Task 7 passed. The typed reader normalizes `RedemptionRequested` logs, reads `redemptionRequestInfo`, maps the six official status enum values, rejects incomplete logs and unknown statuses, and chunks Coston2 log queries to 30 blocks. Fixture tests passed. Live Coston2 verification found 14 events across 1,000 blocks and decoded request `42598332` as `SUCCESSFUL`.

### 2026-08-01 | Default transaction encoder

Task 8 passed. The builder encodes the official nested `ReferencedPaymentNonexistence` proof, including its Merkle proof and response data, plus the redemption request ID for `redemptionPaymentDefault`. It enforces XRP source-address settings, returns the verified Asset Manager target with zero native value, and does not submit transactions. Calldata decode tests and the full 15-test suite passed.

### 2026-08-01 | Protocol state invariants

Task 9 passed. Pure guards now enforce Coston2, the verified Asset Manager target, matching active request state, proof/payment alignment, both FDC deadline conditions, XRP proof settings, and duplicate-execution protection. Build and 20 tests passed.

### 2026-08-01 | SQLite persistence

Task 10 passed. Node's built-in `node:sqlite` now stores incidents, payment checks, proof requests, and executions. Big protocol values round-trip through text storage as bigint, foreign keys are enabled, incident identity is unique, and one active execution is enforced. Build and 23 tests passed.

### 2026-08-01 | Redemption event ingestion

Task 11 passed. `RedemptionIngestor` maps typed `RedemptionRequested` events into complete `DISCOVERED` incidents and safely handles duplicate logs and repeated scans through the incident identity constraint. Build and 25 tests passed.

### 2026-08-01 | Deadline classification

Task 12 passed. The pure classifier keeps requests open at equality or when only one deadline has passed, marks them eligible only after both block and timestamp deadlines are strictly passed, and rejects invalid windows. Build and 30 tests passed.

### 2026-08-01 | XRPL payment provider

Task 13 passed. The JSON-RPC `account_tx` provider queries destination accounts over a ledger range, follows pagination markers, filters incoming Payment transactions, preserves result and memo data, and stores XRP amounts as bigint drops. Build and 32 tests passed.

### 2026-08-01 | XRPL payment matching

Task 14 passed. The matcher now verifies destination, ledger range, validated `tesSUCCESS`, delivered XRP amount, and one exact 32-byte memo reference, with explicit failure statuses and a no-payment result. Build and 38 tests passed.

### 2026-08-01 | FDC request provider

Task 15 passed. The typed FDC verifier provider validates and prepares `ReferencedPaymentNonexistence` requests for `testXRP`, returns exact ABI-encoded request bytes, rejects invalid XRP source-address settings, and keeps submission separate from preparation. Build and 42 tests passed.

### 2026-08-01 | FDC proof persistence and polling

Task 16 passed. The FDC DA Layer proof provider handles pending, confirmed, and failed responses, parses uint64 values losslessly, and returns the full proof with Merkle nodes. Proof state, request bytes, voting round, raw payload, and hash persist across database reopen. The Task 8 encoder was corrected to include the official `merkleProof` plus response data tuple. Build and 46 tests passed.

### 2026-08-01 14:12 UTC | FXRP contract verification

Task 6 passed. Official Coston2 FXRP Asset Manager and FTestXRP addresses, deployed bytecode, read functions, and RedemptionRequested plus RedemptionDefault event ABI verified. pnpm build, 10 Vitest tests, and live pnpm verify:fxrp passed.

### 2026-08-01 14:18 UTC | Asset Manager read adapter

Task 7 passed. Typed RedemptionRequested event and redemptionRequestInfo reader added with 30-block Coston2 log chunking. pnpm build, 13 Vitest tests, and live verify:reader passed with 14 events and request 42598332 decoded as SUCCESSFUL.

### 2026-08-01 14:24 UTC | Default transaction encoder

Task 8 passed. Typed redemptionPaymentDefault calldata builder added with official nested ReferencedPaymentNonexistence proof tuple. Source-address settings are enforced, no transaction is submitted, pnpm build and 15 Vitest tests passed.

### 2026-08-01 14:29 UTC | Protocol state invariants

Task 9 passed. Pure execution guards cover chain, target, request ID, active state, proof matching, both deadlines, XRP source-address settings, and duplicate execution. pnpm build and 20 Vitest tests passed.

### 2026-08-01 14:34 UTC | SQLite persistence

Task 10 passed. Node built-in SQLite schema and repositories added for incidents, payment checks, proof requests, and executions. Bigint round-trips, foreign keys, identity uniqueness, and one active execution verified. pnpm build and 23 Vitest tests passed.

### 2026-08-01 14:36 UTC | Redemption event ingestion

Task 11 passed. RedemptionRequested events now create complete DISCOVERED incidents with idempotent duplicate handling. pnpm build, 25 Vitest tests, and live Coston2 reader-to-SQLite ingestion passed with 14 incidents.

### 2026-08-01 14:41 UTC | Deadline classification

Task 12 passed. Deterministic deadline classifier enforces strict passage of both underlying block and timestamp deadlines, preserves open status at equality or partial passage, and rejects invalid data. pnpm build and 30 Vitest tests passed.

### 2026-08-01 14:47 UTC | XRPL payment provider

Task 13 passed. JSON-RPC account_tx provider added with ledger-range filtering, pagination, incoming Payment extraction, validated/result handling, direct XRP drops parsing, and memo preservation. pnpm build, 32 Vitest tests, and live XRPL smoke test passed.

### 2026-08-01 14:49 UTC | XRPL payment matching

Task 14 passed. Payment matcher verifies destination, ledger range, validation, tesSUCCESS, delivered XRP amount, and exact 32-byte memo reference. pnpm build, 38 Vitest tests, and live provider-to-matcher verification passed.

### 2026-08-01 14:56 UTC | FDC request provider

Task 15 passed. Typed testXRP Flare verifier provider validates and prepares ReferencedPaymentNonexistence requests, returns VALID ABI bytes, and keeps submission separate. pnpm build, 42 Vitest tests, and live verifier verification passed.

### 2026-08-01 15:03 UTC | FDC proof persistence and polling

Task 16 passed. DA Layer proof polling now handles pending, confirmed, and failed states with lossless uint64 parsing. Proof payload, hash, request bytes, and voting round persist across database reopen. Task 8 proof ABI corrected to include merkleProof plus response data. pnpm build and 46 Vitest tests passed.

### 2026-08-01 15:12 UTC | Task 17 complete: transaction execution service

Added manual transaction preparation and restricted Coston2 operator-key execution with network, contract target, operator authorization, replay, and receipt-status checks. Added injected execution tests and verified 51 tests plus TypeScript build.

### 2026-08-01 15:15 UTC | Task 18 complete: incident API routes

Added curl-testable Fastify routes for fixture creation, incident list/detail, XRPL payment checks, FDC requests, proof status, default preparation, and execution. Added API integration coverage for the full backend flow and explicit unavailable-provider errors.

### 2026-08-01 15:19 UTC | Task 19 complete: idempotency and execution locks

Added durable SQLite operation reservations and response replay, conflict handling for in-flight duplicates, and a per-incident execution lock. Concurrent API tests prove one execution attempt, and retries replay the stored result.

### 2026-08-01 15:23 UTC | Task 20 complete: structured logging and evidence export

Added durable state transitions, operation duration and result codes, transaction hash capture, production JSON operation logging, and GET /incidents/:id/evidence. Full test suite, TypeScript build, and live curl smoke checks passed.

### 2026-08-01 16:12 UTC | Audit remediation checkpoint 1

Composition root and durable runtime wiring committed as 2ee2406 and pushed. The server now builds configured Coston2, XRPL, FDC, proof, ingestion, and execution adapters, uses file-backed SQLite from DATABASE_PATH, and exposes POST /ingest with deadline classification. Validation: pnpm build and pnpm test passed with 55 tests.

### 2026-08-01 16:12 UTC | Audit remediation checkpoint 2

Protocol and evidence hardening added. feeUBA is persisted and subtracted from valueUBA for XRPL matching and FDC requests, destinationAddressHash is derived from the incident address, confirmed proofs are validated before storage, nested XRPL errors are surfaced, and failed executions are excluded from RedemptionDefault evidence. CI, MIT license, curl smoke documentation, and protocol semantics references added. Validation: pnpm typecheck, pnpm build, and pnpm test passed with 61 tests.

### 2026-08-01 16:13 UTC | Audit remediation checkpoint 3

Live built-server smoke passed on port 3310 with a file-backed SQLite database. GET /health returned service status and Coston2/manual configuration, POST /fixtures/redemption persisted incident 1, structured operation logging emitted JSON, and an invalid incident POST returned HTTP 400 without an unhandled hook error. Restart-safety coverage now proves the active execution index and idempotency reservation survive database reopen. Validation: pnpm typecheck, pnpm build, and pnpm test passed with 62 tests.

### 2026-08-01 16:14 UTC | Audit remediation checkpoint 4

Closed the durable idempotency fallback edge case by using a fresh UUID whenever the client omits Idempotency-Key, preventing request-id collisions after restart. Validation: pnpm typecheck, pnpm build, and pnpm test passed with 62 tests.

### 2026-08-01 16:24 UTC | Operator credential setup

Generated a fresh local Coston2 operator wallet. The private key is stored only in the ignored .env with mode 600; the public address was verified against the key. Public Coston2 RPC, XRPL Testnet RPC, and development FDC verifier settings were added to .env and the safe template. Node env-file loading was added to start, dev, and verification scripts. Validation: pnpm verify:network returned Coston2 chain ID 114, the built server loaded .env, and /health reported all three providers configured. Faucet funding is pending.

### 2026-08-01 16:27 UTC | Coston2 operator funding

The generated operator address was funded from the Coston2 faucet. Read-only RPC verification returned a balance of 100 C2FLR at the latest block. The private key remains only in the ignored local .env.

### 2026-08-01 16:41 UTC | Live FDC submission and proof polling

Added explicit proof-submit route, dynamic Coston2 Contract Registry resolution for FDC Hub, fee configuration, and Relay, durable submission receipt metadata, split FDC verifier and DA URLs, and transient DA 400 handling. Validation: pnpm typecheck, pnpm build, and pnpm test passed with 63 tests. Live Coston2 request 0x649ff5a88d2882b0144045c406ec651b21dd9c64cec3ac2620a79b3329040e3f reached proof-confirmed round 1413024. Fresh request 0xc4e0031811dad418a8d2234d800040c9a499837da616ce60d45eccac111ef5ea persisted block timestamp 1785602470 across restart. No redemption-default transaction was broadcast.

### 2026-08-01 17:33 UTC | Frontend wireframe and receipt event verification

Added docs/FRONTEND-WIREFRAME.md with five screens and operational states. Execution now requires a matching RedemptionDefault event from the verified Coston2 Asset Manager before storing CONFIRMED or exposing final evidence. Validation: pnpm typecheck, pnpm build, and pnpm test passed with 64 tests. Checkpoint commit 803b43b pushed to origin/main.

### 2026-08-01 17:43 UTC | Live Coston2 redemption outcome

Created controlled request 42618878 in transaction 0x1d159f72465cd5ca946643c2355422483277a021fdea533be5370647d965b837. The request used 10 FXRP, selected agent vault 0x55c815260cBE6c45Fe5bFe5FF32E3C7D746f14dC, and opened XRPL window 19550343-19550911. The agent paid 9,950,000 drops at ledger 19550428 with memo 46425052664100020000000000000000000000000000000000000000028A4FFE, so onchain status is SUCCESSFUL. No default transaction was attempted because the protocol correctly rejects a successful request. The operator FXRP balance is now zero; a fresh unpaid redemption requires another 10 FXRP faucet allotment.
