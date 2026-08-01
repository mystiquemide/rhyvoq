# Rhyvoq Backend — Audit

> The original audit (revision `b1607701`) is preserved below from Section 1 onward.
> The re-audit at the top reflects the current state after the fix commits.

---

## 0. Re-audit — 2026-08-01

Previous audit: `b1607701` — 54 tests, C+ (strong parts, unwired whole).
This re-audit: `2beb84c3a983b193e1a6dacf29e39ed099e0b551` — build clean, 63 tests pass.
Commit delta: 7 commits, 33 files, +1139 lines. Verified against source at HEAD, not commit messages.

Commits since the audit:
- `2beb84c` add live FDC submission workflow
- `6ba6173` record coston2 operator funding
- `6c1f9fa` configure local testnet environment loading
- `ca21dba` avoid idempotency collisions after restart
- `93b6ec1` verify restart safety across database reopen
- `152ecfb` harden protocol validation and audit trail
- `2ee2406` wire runnable backend composition

Verdict: the two High findings and every Medium/Low correctness item are fixed. Remaining gaps are a missing linter, the cosmetic `node:sqlite` warning, and non-code submission blockers (private repo, no frontend, no live testnet evidence yet).

### Audit findings status

| # | Finding | Status | Evidence |
|---|---------|--------|----------|
| HIGH-1 | No composition root, live server 503s | FIXED | `src/bootstrap.ts` builds providers from config; `server.ts:13` calls `buildDependencies`; ingestor reachable via `POST /ingest` (`app.ts:455`) |
| HIGH-2 | In-memory DB wipes ledger on restart | FIXED | `DATABASE_PATH` defaults `./data/rhyvoq.db` (`config.ts:9`), passed at `app.ts:306`; restart-safety test at `test/database.test.ts:94` proves active-execution + idempotency guards survive reopen |
| MED | Idempotency "default" key single-shots POSTs | FIXED | fallback key is now `randomUUID()` (`app.ts:335`) |
| MED | feeUBA unused, amount = gross valueUBA | FIXED | `redemptionPaymentAmount = valueUBA - feeUBA` (`src/domain/redemption-amount.ts`) used in payment-check, proof-request, execution, poller; documented in `docs/PROTOCOL-AMOUNT-SEMANTICS.md` |
| MED | destinationAddressHash not bound to incident | FIXED | `hashXrplAddress(incident.underlyingAddress)` derived and asserted against the proof at `app.ts:249-256` and `proof-poller.ts:44` |
| MED | README overstates runnable status | FIXED | status now "backend runtime baseline complete, testnet evidence still pending"; "backend is wired first" note |
| MED | No integration test of wiring | FIXED | `test/bootstrap.test.ts` added |
| MED | No CI / no linter | PARTIAL | CI added (`.github/workflows/ci.yml`: typecheck + build + test on push/PR); still no eslint/prettier |
| LOW | Logger production-only | FIXED | gated on `config.LOG_OPERATIONS` (`app.ts:317`) |
| LOW | XRPL RPC errors nested, not surfaced | FIXED | `xrpl.ts:210` checks `result.status === "error"`/`result.error` and throws the real message |
| LOW | Poller stored CONFIRMED without validating | FIXED | `proof-poller.ts:41-55` validates the proof against the incident before CONFIRMED, marks FAILED on mismatch |
| LOW | node:sqlite experimental | REMAINS | cosmetic warning on boot |

### Code-review findings (commit b160770) status

| ID | Finding | Status | Evidence |
|----|---------|--------|----------|
| CR-1 | stateFrom lookup 500s on missing incident | FIXED | `onRequest` try/catches `getIncidentById` (`app.ts:339-347`) |
| CR-2 | Reverted execution reported as RedemptionDefault evidence | FIXED | `status === "CONFIRMED" && txHash !== null` filter (`app.ts:524`) |
| CR-3 | Structured evidence log gated to production only | FIXED | now `config.LOG_OPERATIONS` (`app.ts:317`) |
| CR-4 | operationId injection can clobber non-object payloads | FIXED | `parsedObject` guard on injection and return (`app.ts:395,429`) |
| CR-5 | Extra incident SELECT per POST | SKIPPED | kept intentionally, now try/catch-wrapped for FK safety rather than removed |
| CR-6 | Duplicated object-field extraction in onSend | FIXED | `readField` helper (`app.ts:400-408`) |

### Still open

- No linter (eslint/biome). CI catches type/test breakage but not lint rules.
- `node:sqlite` experimental warning, cosmetic.
- Non-code submission blockers (out of scope for code health): repo is private, no frontend, no live testnet evidence or demo yet. Tracked in `docs/TASKS.md`.
- Verify the `valueUBA - feeUBA` amount against the official Flare redemption-default guide before the live run; a wrong amount makes the on-chain default revert. The code and `docs/PROTOCOL-AMOUNT-SEMANTICS.md` commit to this interpretation.

---

## Original audit (revision b1607701)

Audited revision: `b1607701c808276c4c22fbc3c44b5552de9ab8fb` (local `HEAD` == `origin/main`, working tree clean).
Build: clean (`pnpm build`). Tests: 54/54 pass (`pnpm test`).
Scope: `src/` (3,006 LOC), 16 test files. Node 22 / TypeScript ESM / Fastify 5 / viem 2 / zod 4 / vitest 3.

This file consolidates three passes:
1. Backend audit (whole-system review)
2. Repo audit and improvement plan (four phases)
3. Code review of the latest commit `b160770` "add structured operation evidence export"

---

## 1. Executive Summary

Overall health grade: C+ (strong parts, unwired whole). The component-level engineering is genuinely good: `strict` TypeScript, thorough invariant checks, lossless bigint parsing, chunked log queries, a double-execution guard, and 54 passing unit tests. But the repo grades down hard on operability. The server you actually start (`server.ts` -> `buildApp(config)`) wires none of the real providers, so every real operation returns 503, ingestion never runs, and the deadline classifier is never called. State defaults to an in-memory SQLite DB that wipes the execution ledger on restart, which also resets the guard against submitting a duplicate on-chain default. The README claims "backend tasks 1 through 20 complete" and that Rhyvoq "monitors redemption requests," neither of which is true of the runnable artifact.

Top 3 risks:
1. No composition root, the live server can't run the pipeline.
2. Non-durable in-memory DB resets the duplicate-default guard on restart.
3. README/docs overstate runnable status, a judge-facing credibility hit.

Top 3 opportunities:
1. Write a ~60-line bootstrap that builds providers from config and a durable DB path, which turns a tested library into a working demo.
2. Add a CI gate (build + test + typecheck), since none exists.
3. Reconcile the `valueUBA`/`feeUBA` amount against the Flare spec before any testnet run.

Three scores kept separate:
- Code/repo health: solid components, unwired system. B- on its own.
- Hackathon eligibility: repo is private, no frontend, no live URL, no demo. Currently a submission blocker if the event needs a public repo or live product.
- Winner competitiveness: low until the pipeline runs end to end on testnet with a visible incident -> proof -> default -> confirmed-event trail.

---

## 2. Repo Map

Purpose: an FXRP redemption-failure recovery operator on Flare Coston2. It monitors `RedemptionRequested` events, checks whether the agent paid the redeemer on XRPL within the block+timestamp window, prepares the FDC `ReferencedPaymentNonexistence` proof, and submits `redemptionPaymentDefault` for an authorized operator.

Stack: Node 22 (`node:sqlite`, experimental), TypeScript ESM (NodeNext, strict), Fastify 5, viem 2, zod 4, vitest 3. pnpm. No CI, no linter/formatter.

Architecture (layered, clean boundaries):
- `src/config.ts` — zod env schema, strips secrets from `AppConfig`.
- `src/network.ts` — Coston2 chain def + RPC chain-id verification.
- `src/protocol/` — `fxrp.ts` (addresses, ABI), `asset-manager-reader.ts` (event/state reads), `default-transaction.ts` (calldata builder), `invariants.ts` (pre-execution guards).
- `src/providers/` — `xrpl.ts` + `xrpl-matcher.ts` (payment lookup/match), `fdc.ts` (attestation request), `fdc-proof.ts` (proof parse/poll).
- `src/services/` — `execution.ts` (submit + operator/wallet checks), `execution-lock.ts` (async mutex), `proof-poller.ts`.
- `src/domain/deadlines.ts` — window classification.
- `src/ingestion/redemption-ingestor.ts` — event -> incident.
- `src/storage/database.ts` — SQLite repositories + idempotent operation ledger.
- `src/app.ts` — Fastify routes + idempotency/logging hooks. This is where the wiring gap lives.
- `src/server.ts` — entry point.

What surprised me: every real dependency is optional in `AppDependencies` and injected only by tests. `server.ts` passes zero dependencies, so the production process is a fixtures-and-DB shell. `feeUBA` is read from chain and stored on the type but never used in any amount calculation. 16 docs describe a 33-task plan; README says 1-20 done but the runnable server can't execute the core flow.

---

## 3. Audit Report (findings by dimension, severity-rated)

Severity legend: Critical / High / Medium / Low. `(fact)` = verifiable in code, `(judgment)` = opinion.

### Architecture & design

HIGH — No composition root; the live server wires none of the real providers. `(fact)`
`server.ts:12` calls `buildApp(config)` with no second argument; `app.ts:241` defaults `dependencies = {}` and constructs none of `paymentProvider`, `fdcRequestProvider`, `proofPoller`, `assetManagerReader`, or `executionService`. On a real `pnpm start`:
- `/incidents/:id/payment-check` -> 503 (`app.ts:456`)
- `/incidents/:id/proof-request` -> 503 (`app.ts:483`)
- `/incidents/:id/prepare-default` and `/execute` -> 503 (`app.ts:536`, `app.ts:583`)
- `/incidents/:id/proof?poll=true` is a no-op (`app.ts:510`)
`RedemptionIngestor`, `createAssetManagerReader`, the XRPL/FDC providers, `ExecutionService`, and `classifyRedemptionDeadline` are never instantiated outside `test/`. The monitor -> check -> prove -> default pipeline exists only as injected test doubles. Top-priority fix.

LOW — ExecutionLock and the DB active-execution index overlap. `(judgment)`
`app.ts:579` wraps `/execute` in an async lock keyed by incident, and `database.ts:189` enforces one active execution per incident via a partial unique index. Belt-and-suspenders is fine given the stakes; noted so it isn't mistaken for redundancy to remove.

### Code quality

MEDIUM — feeUBA captured but never used; amount is always gross valueUBA. `(fact + judgment)`
The reader pulls `feeUBA` (`asset-manager-reader.ts:145,177`) but no code subtracts it. Both the XRPL match input (`app.ts:153`) and the FDC proof body (`app.ts:168`) use `incident.valueUBA`. If Flare's redemption-default spec expects the paid amount to be `valueUBA - feeUBA`, the matcher misjudges real payments and the on-chain call reverts. The unused `feeUBA` field is the tell that this was never reconciled. Verify against the redemption-default guide referenced in `memory.md`.

Strength — input parsing is careful. `bigintField`/`bytes32Field`/`safeLedgerIndex` (`app.ts:69-100`) reject negatives, enforce 32-byte hex, and bound XRPL ledger indices to `MAX_SAFE_INTEGER`. `parseJsonLossless` (`fdc-proof.ts:58`) preserves bigints via the reviver, avoiding precision loss on proof integers.

### Security

HIGH — In-memory DB default wipes the operation and execution ledger on restart. `(fact)`
`app.ts:244` calls `new RhyvoqDatabase()`; the constructor defaults `filename = ":memory:"` (`database.ts:254`) and nothing passes a path. A restart drops all incidents, stored proof payloads, executions, and the idempotency ledger. The duplicate-default guard is the RAM-resident partial unique index (`database.ts:189`) plus the operations table, so a process bounce lets the same `redemptionPaymentDefault` be prepared and submitted again. For a fund-adjacent on-chain action that's a safety gap, not just lost evidence.

MEDIUM — Idempotency fallback key "default" single-shots every POST per incident. `(fact)`
In `onRequest` (`app.ts:273`), with no `Idempotency-Key` header `requestKey` falls back to the literal `"default"`, so `operationKey = route:incidentId:default`. After the first call completes, `onSend` stores the response (`app.ts:336-344`) and every later identical call replays it (`app.ts:289-294`). You cannot re-run a payment check, proof request, or prepare on the same incident without supplying a unique header. This will bite a live demo retry.

MEDIUM — destinationAddressHash is never bound to the incident. `(fact)`
`proofRequestBody` (`app.ts:167`) requires `destinationAddressHash` from the request body with no fallback and never derives it from `incident.underlyingAddress`. `executionContext` (`app.ts:190-197`) checks amount/blocks/timestamp/reference against the incident but not the destination hash. `invariants.ts:60` then compares the proof's `destinationAddressHash` to `expectedPayment.destinationAddressHash`, which was copied from the proof's own request body (`app.ts:209`), so the check is self-referential and always passes. The Asset Manager binds by `requestId` so this isn't fund-losing, but the app's own guard is a no-op.

Strength — secret hygiene is clean. `.gitignore` excludes `.env`/`.env.*` with an `!.env.example` exception; `git ls-files` shows no tracked secrets. `loadConfig` strips `FDC_API_KEY` and `OPERATOR_PRIVATE_KEY` from `AppConfig` (`config.ts:65-71`). `EXECUTION_MODE` defaults to `manual`, so `execute` refuses to broadcast (`execution.ts:105`). Operator identity is checked three ways (caller == operator, wallet == operator, key -> address) at `execution.ts:111-116,166`.

### Testing

MEDIUM — Good unit coverage, zero coverage of the real server wiring. `(fact + judgment)`
54 tests across 16 files, all asserting behavior (decoded calldata, status transitions, match statuses, invariant throws), not just execution. But because no composition root exists, nothing tests that a config actually produces a working server, so the highest-impact defect is invisible to the suite. No integration/e2e test boots the server and drives the full incident -> execute flow against realistic provider fakes.

### Performance

Healthy. Log reads are chunked at 30 blocks (`asset-manager-reader.ts:17,104`), XRPL pagination guards against a non-advancing marker (`xrpl.ts:166`), no N+1 or unbounded growth of note.

### Dependencies

Healthy and lean: fastify, viem, zod runtime; tsx, typescript, vitest, @types/node dev. `pnpm-lock.yaml` present. No heavy or unmaintained packages. License is "to be selected" — pick one before any public release.

### DevEx & operations

MEDIUM — No CI and no linter/formatter. `(fact)`
No `.github/workflows`, no eslint/prettier/biome config. `tsconfig` has `strict` + `noEmitOnError`, which is the only guardrail, and it only runs when someone remembers to `pnpm build`. Nothing prevents a broken commit from landing.

LOW — Structured logs only emit in production. `operationLogger` logs JSON only when `NODE_ENV === "production"` (`app.ts:255`); in any other env the evidence log is silent, awkward for a testnet demo where you want to show the operation trail.

### Documentation

MEDIUM — README overstates runnable status. `(fact)`
README says "backend tasks 1 through 20 complete" and "It monitors redemption requests, checks the XRP payment window..." The runnable server does none of that. "Start the API with `pnpm start`, then use the routes" implies the routes work; they 503. Judge-facing: a reviewer who runs it as documented hits dead endpoints. `docs/TASKS.md` is honest (Tasks 21-33 including frontend and submission preflight are TODO), so the top-level README is the stale surface.

LOW — node:sqlite experimental warning. Prints `ExperimentalWarning` on every boot (`database.ts:1`). Worth a README note.

### Hackathon eligibility & competitiveness (scored separately)

- Code/repo health: solid components, unwired system. B- on its own.
- Eligibility: the repo is private (`github.com/mystiquemide/rhyvoq`). If Flare Summer Signal requires a public repo or a live product, this is currently a blocker. No frontend, no live URL, no demo video. Deadline is Aug 14 2026 per `memory.md`.
- Winner competitiveness: low until the pipeline runs end to end on testnet with a visible incident -> proof -> default -> confirmed-event trail. The evidence/operation-log design is a genuine differentiator once it actually executes.
- Not verifiable from here (private repo, no browser auth): live GitHub front page, About metadata, topics, submission-form state. Confirm those manually against the event rules.

---

## 4. Improvement Strategy

Theme 1 — There is no composition root. Most High/Medium findings trace to `buildApp` treating every real dependency as optional and `server.ts` supplying none. Target: a `bootstrap.ts` (or expanded `server.ts`) that reads `config`, constructs the XRPL/FDC/reader/execution/ingestor instances, opens a durable DB, and injects them. Principle: the wiring layer is code, and it should be tested like code.

Theme 2 — State is not durable, which undermines a safety guarantee. The in-memory default silently voids the duplicate-default protection on restart. Target: DB path from config, default to a file, keep `:memory:` only for tests. Principle: guards that live only in RAM aren't guards for a long-running operator.

Theme 3 — Protocol amount/destination semantics are unverified against the spec. `feeUBA` is ignored and `destinationAddressHash` isn't tied to the incident. Target: derive both from incident/chain data and assert them. Principle: the operator's own validation must be independent of the proof it's checking.

Theme 4 — No automated enforcement. No CI, no lint, no integration test of the wiring. Target: a CI job running build + typecheck + test on every push, plus one end-to-end wiring test.

Explicitly not fixing now: the redundant lock+index overlap (harmless), the experimental-SQLite warning (cosmetic), swapping SQLite for a heavier DB (unnecessary at this scale). Frontend is out of scope for a backend audit; it's tracked in TASKS.md.

Definition of done: `pnpm start` with a filled `.env` serves a real incident -> payment-check -> proof-request -> prepare -> execute flow (manual mode returns a prepared tx, operator-key mode returns 503 only when unconfigured); DB persists across restart and the duplicate-default guard survives a bounce; CI is green on build+test+typecheck; README matches runnable reality; zero High findings.

---

## 5. Task Plan

### Quick wins (high impact, S effort — do immediately)
- QW1: Default the DB to a file path from config instead of `:memory:`. `app.ts:244`, `config.ts`, `database.ts:254`.
- QW2: Correct the README status claims to match TASKS.md and label unwired endpoints. `README.md`.
- QW3: Add a minimal CI workflow (build + typecheck + test). `.github/workflows/ci.yml`.
- QW4: Emit the structured operation log outside production too (or gate on a `LOG_OPERATIONS` flag). `app.ts:255`.

### Milestone 0 — Safety net
| ID | Title | Files | Acceptance | Effort | Risk | Deps |
|----|-------|-------|-----------|--------|------|------|
| T0.1 | CI gate | `.github/workflows/ci.yml` | Push runs `pnpm build && pnpm test`, red on failure | S | none | - |
| T0.2 | Wiring integration test (failing first) | `test/bootstrap.test.ts` | Boots app from config with realistic fakes and drives incident -> execute; fails against current code | M | none | - |

### Milestone 1 — Critical fixes
| ID | Title | Files | Acceptance | Effort | Risk | Deps |
|----|-------|-------|-----------|--------|------|------|
| T1.1 | Composition root | `src/bootstrap.ts`, `server.ts`, `app.ts` | `pnpm start` wires real providers from config; T0.2 passes | L | med (touches startup) | T0.2 |
| T1.2 | Durable DB + guard survives restart | `app.ts:244`, `config.ts`, `database.ts` | DB file persists; restart keeps active-execution index; test proves duplicate default blocked after reopen | M | med | - |
| T1.3 | Verify + fix amount semantics | `app.ts:153,168`, `asset-manager-reader.ts` | Amount matches Flare spec (with or without `feeUBA`), documented with a spec citation; test asserts it | M | low | - |

### Milestone 2 — High-leverage
| ID | Title | Files | Acceptance | Effort | Risk | Deps |
|----|-------|-------|-----------|--------|------|------|
| T2.1 | Bind destination hash to incident | `app.ts:167,190`, `invariants.ts` | Hash derived from `incident.underlyingAddress` and asserted, not self-referential; negative test added | M | low | T1.1 |
| T2.2 | Fix idempotency fallback key | `app.ts:273` | Non-fixture POSTs use a body-derived key or only cache terminal ops; re-running a payment check works | M | med | - |
| T2.3 | End-to-end curl smoke doc | `README.md`, `scripts/` | Documented manual-mode flow reproducible via curl after `pnpm start` | S | none | T1.1 |

### Milestone 3 — Quality & polish
| ID | Title | Files | Acceptance | Effort | Risk | Deps |
|----|-------|-------|-----------|--------|------|------|
| T3.1 | Linter + format | `eslint`/`biome` config, CI | Lint runs in CI, repo passes | S | low | T0.1 |
| T3.2 | XRPL RPC error nesting | `xrpl.ts:201` | Surfaces `result.status==="error"`/`result.error` as the real message; test with an error fixture | S | low | - |
| T3.3 | Validate proof at store time | `proof-poller.ts:39` | CONFIRMED proof checked against request bytes/incident before persist | S | low | - |
| T3.4 | Pick a license | `LICENSE`, `package.json` | License chosen and referenced | S | none | - |

### Implementation sketches (top 3)

T1.1 Composition root. Add `src/bootstrap.ts` exporting `buildDependencies(config): AppDependencies`. Branch on config presence: if `XRPL_RPC_URL` build `new XrplJsonRpcPaymentProvider`; if `FDC_API_URL`+`FDC_API_KEY` build `FlareFdcVerifierProvider` and `FlareFdcDataAvailabilityProvider` (wrap the latter in `ProofStatePoller`); if `COSTON2_RPC_URL` build a viem `PublicClient` -> `createAssetManagerReader` -> an `assetManagerReader` adapter; construct `ExecutionService` with `mode: config.EXECUTION_MODE` and, when `testnet_operator_key`, `createCoston2OperatorClients`. Pass the result into `buildApp(config, deps)` in `server.ts`. Gotcha: the private key is intentionally stripped from `AppConfig`, so read it in `bootstrap` from `process.env` and never log it. Gotcha: `assetManagerReader` interface (`app.ts:21`) is narrower than the reader's return, write a thin adapter.

T1.2 Durable DB. Add `DATABASE_PATH` to the zod schema defaulting to `./data/rhyvoq.db`; pass it to `new RhyvoqDatabase(config.DATABASE_PATH)`; keep `:memory:` in tests via the existing constructor arg. The partial unique index (`database.ts:189`) is recreated idempotently on reopen (`CREATE ... IF NOT EXISTS`). Test: open file DB, create incident + PREPARED execution, close, reopen, assert a second `createExecution` with an active status throws. Gotcha: ensure `data/` exists before opening, and add it to `.gitignore`.

T1.3 Amount semantics. Pull the exact field definition from Flare's redemption-default guide. If the paid amount is `valueUBA - feeUBA`, thread `feeUBA` into the incident and compute `amount = valueUBA - feeUBA` at `app.ts:153,168`; if it's gross `valueUBA`, delete the dead `feeUBA` plumbing and add a comment citing the spec. Either way add a test asserting the chosen formula. Gotcha: the payment matcher and the proof body must use the same formula, they're two call sites.

---

## 6. Code Review — commit b160770 "add structured operation evidence export"

Reviewed the diff of the latest commit (`git diff HEAD~1 HEAD`). Changes: added `StructuredOperationLogEntry` + `operationLogger` dependency, `onSend` now injects `operationId` and captures `stateTo`, new `/incidents/:id/evidence` route, and DB `state_from`/`state_to` columns with an `ensureOperationColumns` migration and `stateFrom` derivation in `reserveOperation`.

Six findings, correctness first.

1. CORRECTNESS (regression) — `database.ts:483`: stateFrom lookup 500s on missing incident.
   `reserveOperation` now derives `stateFrom` via `this.getIncidentById(input.incidentId).status`. For a well-formed but nonexistent incident id, `getIncidentById` throws, the catch finds no existing operation and rethrows, and the error escapes the un-try/catch'd `onRequest` hook (`app.ts:275`), so Fastify returns HTTP 500. Before this commit the reservation succeeded and the route handler's own try/catch turned the missing incident into a clean 400. A valid client error now surfaces as an unhandled 500, and no operation record is created. CONFIRMED.

2. CORRECTNESS — `app.ts:415`: reverted execution reported as RedemptionDefault evidence.
   The `/evidence` route selects the event execution with `executions.find(e => e.txHash !== null)`, which also matches FAILED (reverted) executions, since `/execute` stores `txHash` on revert (`app.ts:609-614`). The route then emits a `{ name: "RedemptionDefault", transactionHash, evidence: "transaction_receipt_recorded..." }` event for a reverted transaction, violating the repo's evidence policy ("never claim a recovery, proof, or transaction without a real receipt, protocol event"). Fix: filter on `status === "CONFIRMED"`. CONFIRMED.

3. ALTITUDE — `app.ts:255`: structured evidence log gated to production only.
   The default `operationLogger` only `console.log`s when `NODE_ENV === "production"`. The feature this commit is named for produces no output during a dev/testnet demo, exactly where it would be shown. A `LOG_OPERATIONS` flag or logging by default fits the intent. CONFIRMED.

4. CORRECTNESS (robustness) — `app.ts:319`: operationId injection can clobber non-object payloads.
   `onSend` injects `operationId` by reconstructing the body from `parsed`, which falls back to `{}` for any non-plain-object payload. If a POST route ever returned a JSON array or scalar, the real body would be replaced with `{"operationId":"..."}`. All current POST routes return objects so it isn't triggered today, but the injection should skip re-serialization when the parse fell back to `{}`. PLAUSIBLE.

5. EFFICIENCY — `database.ts:482`: extra incident SELECT per POST.
   `reserveOperation` issues an additional `SELECT * FROM incidents` on every incident-targeting POST solely to capture `stateFrom`, before the handler runs its own `getIncidentById`. Capture it in the handler or pass it in rather than re-querying in the hook. CONFIRMED.

6. SIMPLIFICATION — `app.ts:323`: duplicated object-field extraction in onSend.
   The `value && typeof === "object" && field in value` guarded read is repeated three times (txHash from result, txHash from execution, stateTo from incident). A small `readField(obj, key)` helper removes the duplication and casting noise. CONFIRMED.

---

## 7. Open Questions

1. Amount formula: does the Flare redemption-default proof expect `valueUBA` or `valueUBA - feeUBA`? Decides T1.3 and whether real testnet proofs verify.
2. Execution autonomy: should `/execute` require a human approval step, or run autonomously once a proof confirms? Affects T2.2's idempotency design. (`memory.md` lists this as an open question.)
3. Repo visibility for judging: does Flare Summer Signal require a public repo and/or a live product? The repo is currently private with no frontend.
4. Deprecation: `deadlines.ts` and `redemption-ingestor.ts` are fully built but unreferenced by any route. Are they meant to be driven by a background poller loop (not yet written) or exposed via an ingestion endpoint? Determines whether T1.1 also needs a scheduler.
