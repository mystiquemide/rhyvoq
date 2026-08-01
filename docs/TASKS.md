# Rhyvoq Task Plan

Status: Phase 2 planning  
Build order: backend and provider layer first, frontend last  
Complexity: S under 2 hours, M half day, L one day or less

Tasks marked CRITICAL PATH block three or more later tasks.

## Setup

Task 1: Keep the private repository and checkpoint workflow configured  
Owner: DevOps  
Complexity: S  
Depends on: none  
Status: DONE  
Done when: The private GitHub repository exists, `main` tracks `origin/main`, and checkpoint commits can be pushed.

Task 2: Verify local toolchain and runtime versions  
Owner: DevOps  
Complexity: S  
Depends on: Task 1  
Status: TODO  
Done when: Node.js, package manager, TypeScript, Docker if required, and curl versions are recorded in the README.

Task 3: Create backend package foundation  
Owner: Backend  
Complexity: M  
Depends on: Task 2  
Status: TODO  
Done when: A TypeScript backend starts, exposes `GET /health`, and has a passing test command.

Task 4: Add environment validation  
Owner: Backend  
Complexity: S  
Depends on: Task 3  
Status: TODO  
Done when: Missing required configuration fails with readable errors and no secret values are logged.

## Contracts and protocol verification

Task 5: Verify Coston2 network configuration  
Owner: Backend  
Complexity: S  
Depends on: Task 2  
Status: TODO  
Critical path  
Done when: The configured RPC returns chain ID 114 and the service rejects unsupported networks.

Task 6: Verify FXRP Asset Manager address and ABI  
Owner: Backend  
Complexity: M  
Depends on: Task 5  
Status: TODO  
Critical path  
Done when: The exact Coston2 Asset Manager address, ABI, and `RedemptionRequested` event decode are verified from official sources or deployed bytecode.

Task 7: Implement Asset Manager read adapter  
Owner: Backend  
Complexity: M  
Depends on: Task 6  
Status: TODO  
Critical path  
Done when: The adapter reads redemption events and request state using typed calls and passes fixture tests.

Task 8: Implement default-action transaction builder  
Owner: Backend  
Complexity: M  
Depends on: Task 6  
Status: TODO  
Critical path  
Done when: The adapter builds a correctly encoded `redemptionPaymentDefault` transaction request without submitting it.

Task 9: Lock protocol state invariants  
Owner: Security  
Complexity: M  
Depends on: Tasks 7 and 8  
Status: TODO  
Done when: Deadline, request ID, proof, network, and duplicate-execution invariants are written as tests.

## Backend and providers

Task 10: Create SQLite schema and repositories  
Owner: Backend  
Complexity: M  
Depends on: Task 3  
Status: TODO  
Done when: Incidents, payment checks, proof requests, and executions persist and unique constraints work.

Task 11: Build redemption event ingestion  
Owner: Backend  
Complexity: M  
Depends on: Tasks 7 and 10  
Status: TODO  
Critical path  
Done when: A known `RedemptionRequested` event creates exactly one complete incident record.

Task 12: Implement deadline classification  
Owner: Backend  
Complexity: S  
Depends on: Tasks 7 and 10  
Status: TODO  
Critical path  
Done when: Block and timestamp boundary tests classify every required incident state correctly.

Task 13: Add XRPL payment provider interface  
Owner: Backend  
Complexity: M  
Depends on: Task 3  
Status: TODO  
Done when: A provider can query destination transactions over the required underlying block range.

Task 14: Implement payment reference matcher  
Owner: Backend  
Complexity: M  
Depends on: Tasks 12 and 13  
Status: TODO  
Critical path  
Done when: Positive, wrong-destination, wrong-amount, wrong-reference, and no-payment fixtures classify correctly.

Task 15: Implement FDC request provider interface  
Owner: Backend  
Complexity: M  
Depends on: Tasks 7, 12, and 14  
Status: TODO  
Critical path  
Done when: The provider creates a `ReferencedPaymentNonexistence` request with all required parameters.

Task 16: Persist and poll proof state  
Owner: Backend  
Complexity: M  
Depends on: Tasks 10 and 15  
Status: TODO  
Done when: Pending, confirmed, rejected, and failed proof states survive process restart.

Task 17: Build transaction execution service  
Owner: Backend  
Complexity: M  
Depends on: Tasks 8, 9, and 16  
Status: TODO  
Critical path  
Done when: Manual preparation and restricted Coston2 operator-key execution both enforce network, authorization, and replay checks.

Task 18: Add incident API routes  
Owner: Backend  
Complexity: M  
Depends on: Tasks 10 through 17  
Status: TODO  
Critical path  
Done when: Health, incident list, detail, payment check, proof request, proof status, prepare, execute, and fixture routes return documented JSON.

Task 19: Add idempotency and execution locks  
Owner: Backend  
Complexity: M  
Depends on: Tasks 10 and 17  
Status: TODO  
Critical path  
Done when: Concurrent duplicate requests produce one operation and one execution attempt.

Task 20: Add structured logging and evidence export  
Owner: Backend  
Complexity: S  
Depends on: Task 18  
Status: TODO  
Done when: Every operation has an ID, state transition, duration, result code, and transaction hash when available.

## Frontend, last

Task 21: Implement incident console design system  
Owner: Frontend  
Complexity: M  
Depends on: Task 18  
Status: TODO  
Done when: The frontend displays documented API states using the approved Rhyvoq visual system.

Task 22: Implement incident list and detail screens  
Owner: Frontend  
Complexity: M  
Depends on: Tasks 18 and 21  
Status: TODO  
Done when: A user can inspect an incident, deadline, payment state, proof state, and next allowed action.

Task 23: Implement wallet and network handling  
Owner: Frontend  
Complexity: M  
Depends on: Tasks 17 and 22  
Status: TODO  
Done when: Unsupported networks are blocked and pending, confirmed, and failed wallet states are visible.

Task 24: Implement execution review and confirmation screens  
Owner: Frontend  
Complexity: M  
Depends on: Tasks 22 and 23  
Status: TODO  
Done when: The review screen shows chain ID, contract, function, request ID, proof reference, fee, and explorer link.

## Testing

Task 25: Write domain unit tests  
Owner: QA  
Complexity: M  
Depends on: Tasks 9, 12, and 14  
Status: TODO  
Done when: Deadline, payment, state transition, and idempotency tests pass.

Task 26: Write provider integration tests  
Owner: QA  
Complexity: M  
Depends on: Tasks 7, 13, 15, and 17  
Status: TODO  
Done when: Flare, XRPL, FDC, and transaction adapters pass mocked and testnet-backed checks where available.

Task 27: Write curl smoke-test script  
Owner: QA  
Complexity: M  
Depends on: Task 18  
Status: TODO  
Critical path  
Done when: A script tests health, fixture ingestion, incident detail, payment check, proof request, proof polling, preparation, and failure responses.

Task 28: Run real Coston2 backend verification  
Owner: QA  
Complexity: L  
Depends on: Tasks 17, 18, 25, 26, and 27  
Status: TODO  
Critical path  
Done when: At least one real Coston2 read flow and one confirmed default-action transaction are linked in the evidence log, or the exact blocker is documented.

Task 29: Run clean-clone verification  
Owner: QA  
Complexity: M  
Depends on: Task 28  
Status: TODO  
Done when: A fresh environment follows the README and reproduces the backend curl flow without manual source edits.

## Deployment and submission

Task 30: Prepare Coston2 deployment configuration  
Owner: DevOps  
Complexity: M  
Depends on: Tasks 4 and 28  
Status: TODO  
Done when: Public backend configuration is reproducible and secrets are supplied only through environment variables.

Task 31: Add README evidence and architecture links  
Owner: DevOps  
Complexity: M  
Depends on: Tasks 20, 28, and 29  
Status: TODO  
Done when: Every submission claim links to a test, transaction, source file, official document, or clearly labelled fixture.

Task 32: Record the backend-first product run  
Owner: Product Manager  
Complexity: M  
Depends on: Tasks 28 and 31  
Status: TODO  
Done when: The walkthrough shows the incident, proof, transaction, confirmed event, and replay rejection in under three minutes.

Task 33: Run submission preflight  
Owner: QA  
Complexity: M  
Depends on: Tasks 29 through 32  
Status: TODO  
Done when: Repository, product URL, video, transaction links, network disclosure, team information, and submission form pass a final checklist.

## Checkpoint policy

At the end of every completed milestone:

1. Run the relevant tests.
2. Run curl checks for backend changes.
3. Run `./scripts/log-milestone.sh` with the result.
4. Commit only the completed scope.
5. Push to the private GitHub repository.
6. Report the commit, validation, and next task.
