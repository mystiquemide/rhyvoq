# Rhyvoq Product Requirements Document

Status: Draft for approval  
Working name: Rhyvoq  
Product concept: FXRP redemption failure recovery operator  
Hackathon: Flare Summer Signal  
Track: Interoperable Asset Products  
Network target: Coston2  
Deadline: August 14, 2026 at 20:59 UTC, based on the supplied hackathon brief

## 1. Overview

Rhyvoq monitors FXRP redemption requests and helps an authorized operator handle a missed XRP payment. It reads the `RedemptionRequested` event, calculates the protocol deadline, checks whether the expected XRP payment exists, prepares the Flare Data Connector proof of payment non-existence, and submits the documented redemption-default action.

The product is for FAssets agent operators, infrastructure teams, and protocol integrators. It matters because a missed redemption currently requires a multi-step operational process across Flare, FDC, and the XRP Ledger.

Flare’s official guide documents the workflow:

1. Observe the `RedemptionRequested` event.
2. Wait for both the underlying block and timestamp deadlines.
3. Check the XRP Ledger payment and memo reference.
4. Create a `ReferencedPaymentNonexistence` FDC attestation request.
5. Retrieve the proof.
6. Call `redemptionPaymentDefault` with the proof and redemption request ID.
7. Confirm the `RedemptionDefaulted` event.

Source: https://dev.flare.network/fassets/developer-guides/fassets-redemption-default

The hackathon product will support FXRP on Coston2 only. It will not attempt to become a general FAssets explorer, keeper network, wallet, lending protocol, or mainnet automation service.

### Problem statement

When an FAssets agent fails to make the required XRP redemption payment before the protocol deadline, an operator needs to identify the request, verify the exact payment conditions, obtain an FDC non-payment proof, and execute the protocol’s default path. Missing a deadline or submitting an incorrect proof can delay recovery and create false operational status.

### Product outcome

Rhyvoq gives an operator one incident record with:

- the redemption request ID
- responsible agent vault
- expected XRP destination
- payment reference
- block and timestamp deadlines
- payment verification state
- FDC proof state
- transaction state
- final onchain event

### Assumptions

- FXRP redemption contracts and Coston2 addresses are available and callable.
- The FAssets Periphery Contracts package or equivalent ABI can read the required protocol state.
- XRP Ledger access is available through an XRPL client or provider.
- FDC attestation requests can be created and retrieved on the target testnet.
- The project has one operator-controlled signing account funded for Coston2 fees.
- No user funds are held by Rhyvoq.
- The first recorded product run may use a real Coston2 testnet fixture if a naturally failed redemption is unavailable. Any fixture must be labelled clearly.

### Unknowns requiring early validation

- Exact Coston2 FXRP Asset Manager address.
- Exact deployed contract ABI and function signature.
- Current FDC request and proof retrieval flow for the target environment.
- Whether the demo can create a controlled failed redemption without relying on external agents.
- Whether execution is operator-approved or fully automated.

## 2. User Roles

### Redemption operator

Needs to monitor requests, understand deadlines, verify non-payment, approve execution, and obtain a verifiable transaction receipt.

### FAssets agent operator

Needs visibility into redemption incidents involving the agent vault and a safe way to initiate the protocol-defined default process.

### Protocol integrator

Needs a reproducible service or script that can consume redemption events and expose an honest operational state.

### Anonymous observer

Needs to inspect public incident status, contract addresses, proof references, and explorer links without connecting a wallet.

### Wallet signer

The operator uses a Coston2-compatible EVM wallet to approve and submit the transaction. Rhyvoq must never request a seed phrase or private key through the UI.

### Network behavior

- The product must show Coston2 before any action.
- The product must block signing on an unsupported network.
- The product must display pending, confirmed, and failed transaction states.
- The product must show the estimated gas or transaction fee before approval when available.

## 3. Core Features

### P0: Redemption event ingestion

Read `RedemptionRequested` events for FXRP and create incident records containing the request ID, vault, redeemer, XRP destination, payment reference, amount, block deadline, and timestamp deadline.

KPI: 100 percent of fixture events produce a complete incident record with no missing required fields.

### P0: Deadline and eligibility engine

Calculate whether a redemption is pending, still within its payment window, eligible for non-payment verification, or ineligible for default execution.

KPI: Boundary tests correctly classify requests immediately before, at, and after both protocol deadlines.

### P0: XRP payment verification

Check the expected XRP destination, amount, deadline range, and payment reference. Confirm whether a matching payment exists.

KPI: Payment fixtures are classified correctly with zero false success states in the test suite.

### P0: FDC proof preparation

Create the `ReferencedPaymentNonexistence` attestation request with the protocol-required parameters and expose its state.

KPI: A known failed redemption produces a reproducible proof request with all required parameters.

### P0: Default action execution

Allow an authorized operator to submit `redemptionPaymentDefault` with the proof and redemption request ID.

KPI: At least one real Coston2 transaction confirms the expected protocol event, or the project explicitly documents the exact blocker.

### P0: Honest state reconciliation

Derive incident status from chain events, transaction receipts, and proof state. The backend must not mark a recovery complete based only on an internal boolean.

KPI: Every success status maps to a confirmed receipt or protocol event.

### P0: Replay and authorization protection

Prevent duplicate execution, stale execution, unauthorized execution, wrong-chain signing, and invalid proof submission.

KPI: All critical security tests pass, including duplicate, stale, invalid-proof, unauthorized, and wrong-network cases.

### P1: Incident console

Show a single operational view with state, deadlines, proof status, action controls, errors, and explorer links.

KPI: A judge can identify the next valid action within 10 seconds of opening an incident.

### P1: Reproducible failure replay

Provide a command or public link that loads a known Coston2 redemption fixture and reproduces the state transition and evidence chain.

KPI: A clean environment can replay the recorded incident using the README instructions without manual intervention.

### P1: Evidence export

Export the incident ID, proof reference, transaction hash, event name, and timestamps for the submission record.

KPI: Every recorded product run has a complete evidence bundle with no manually typed transaction hash.

## 4. User Stories

### Event ingestion

As a redemption operator, I want new redemption requests indexed automatically so that I do not have to search raw chain events manually.

As an anonymous observer, I want to inspect the redemption request data without connecting a wallet so that the incident is independently understandable.

### Deadline handling

As a redemption operator, I want to see both block and timestamp deadlines so that I do not execute too early.

As a protocol integrator, I want the deadline calculation to be deterministic so that the same request produces the same eligibility result across environments.

### Payment verification

As a redemption operator, I want the expected XRP destination, amount, and memo reference displayed together so that I can verify the correct payment.

As an anonymous observer, I want the payment verification result tied to the redemption ID so that a generic XRP payment cannot be mistaken for the expected redemption payment.

### FDC proof preparation

As a redemption operator, I want Rhyvoq to prepare the required FDC request fields so that I avoid copying protocol values incorrectly.

As a protocol integrator, I want the proof request to be reproducible from the incident record so that the flow can be tested independently.

### Default execution

As an authorized operator, I want to review the exact redemption ID and proof before signing so that I retain control over execution.

As a wallet signer, I want clear pending, confirmed, and failed transaction states so that I know whether the protocol action completed.

### Security

As an operator, I want duplicate and unauthorized actions rejected so that one incident cannot be processed twice or by an unknown account.

As a protocol integrator, I want chain ID and contract addresses validated before signing so that the service cannot submit to the wrong network.

### Evidence

As a hackathon judge, I want an explorer link and reproducible incident record so that I can verify the Flare integration without trusting screenshots.

## 5. Acceptance Criteria

### Feature: Redemption event ingestion

- Given a valid `RedemptionRequested` event, when the indexer processes it, then an incident record is created.
- The record includes request ID, agent vault, redeemer, destination, payment reference, amount, first underlying block, last underlying block, and last underlying timestamp.
- Processing the same event twice does not create duplicate incidents.
- An event with missing required fields is rejected and logged.

### Feature: Deadline and eligibility engine

- A request before the deadline is marked `PAYMENT_WINDOW_OPEN`.
- A request after the deadline with no payment is marked `ELIGIBLE_FOR_PROOF`.
- A request with a matching payment is marked `PAYMENT_FOUND`.
- A request with an invalid or incomplete deadline is marked `INVALID_DATA`.
- Block and timestamp checks are both enforced.

### Feature: XRP payment verification

- The verifier checks destination, amount, deadline range, and payment reference.
- A payment to the wrong destination is not accepted.
- A payment with the wrong amount is not accepted.
- A payment with the wrong reference is not accepted.
- The verifier records the source transaction hash when a valid payment is found.

### Feature: FDC proof preparation

- The request includes the first underlying block as `minimalBlockNumber`.
- The request includes the last underlying block as `deadlineBlockNumber`.
- The request includes the last underlying timestamp as `deadlineTimestamp`.
- The request includes the expected destination hash, amount, and payment reference.
- XRP-specific source-address fields are set according to the official flow.
- The proof request status is visible and persisted.

### Feature: Default action execution

- Execution is blocked before both deadlines pass.
- Execution requires the expected redemption request ID.
- Execution requires the expected proof.
- The wallet must be connected to Coston2 before signing.
- The UI shows a pending state after submission.
- The UI shows confirmed only after a receipt and expected event.
- The UI shows failed with a readable reason if the transaction reverts.

### Feature: Replay and authorization protection

- A completed request cannot be executed again.
- A pending request cannot be executed by a second worker.
- An unauthorized operator cannot submit the action.
- A proof for another request is rejected.
- A wrong-chain wallet is blocked before signing.
- A stale incident is re-read from chain before execution.

### Feature: Incident console

- The screen identifies the current network.
- The screen shows one primary action for the current state.
- The screen shows the deadline and remaining status.
- The screen exposes the explorer link after submission.
- The screen uses green only for confirmed onchain success.
- No screen claims recovery without a receipt or protocol event.

### Feature: Failure replay

- A known testnet fixture can be loaded by request ID.
- The README command reproduces the same incident state.
- The replay output includes the same proof parameters.
- The final result links to the same recorded transaction or clearly labelled fixture limitation.

## 6. RICE Backlog

Scoring assumptions: Reach and Impact use a 1 to 10 scale. Confidence is a percentage. Effort uses person-days. RICE score equals Reach multiplied by Impact multiplied by Confidence divided by Effort.

| Rank | Feature | Reach | Impact | Confidence | Effort | RICE | Priority |
|---:|---|---:|---:|---:|---:|---:|---|
| 1 | Redemption event ingestion | 6 | 9 | 0.90 | 1.0 | 48.6 | P0 |
| 2 | Deadline and eligibility engine | 6 | 9 | 0.90 | 1.0 | 48.6 | P0 |
| 3 | FDC proof preparation | 5 | 10 | 0.80 | 1.5 | 26.7 | P0 |
| 4 | Default action execution | 5 | 10 | 0.70 | 1.5 | 23.3 | P0 |
| 5 | XRP payment verification | 5 | 9 | 0.80 | 1.5 | 24.0 | P0 |
| 6 | Honest state reconciliation | 5 | 9 | 0.85 | 1.5 | 25.5 | P0 |
| 7 | Replay and authorization protection | 4 | 10 | 0.90 | 1.5 | 24.0 | P0 |
| 8 | Incident console | 4 | 7 | 0.85 | 1.5 | 15.9 | P1 |
| 9 | Reproducible failure replay | 4 | 8 | 0.75 | 1.0 | 24.0 | P1 |
| 10 | Evidence export | 3 | 6 | 0.90 | 0.5 | 32.4 | P1 |

The RICE numbers are directional. The hackathon scoring priority remains proof of the Flare transaction above UI polish.

## 7. KPIs

### Build KPIs

- One confirmed Coston2 default-action transaction.
- One reproducible FDC non-payment proof request.
- 100 percent passing critical contract and integration tests.
- Zero duplicate execution successes in replay tests.
- Zero UI success states without confirmed chain evidence.
- Clean-clone reproduction completed in under 15 minutes.

### Submission KPIs

- Product walkthrough under three minutes.
- Every important claim linked to code, test, transaction, or official documentation.
- At least three independent reviewers can understand the flow without a live explanation.
- No broken links in the README, product URL, explorer links, or submission form.

### Product discovery KPIs

- Three conversations with FAssets or Flare infrastructure builders.
- One written response confirming whether missed-redemption recovery is operationally useful.
- One response identifying the most important missing failure mode.

These are validation signals, not proof of market size.

## 8. Out of Scope

- Mainnet deployment.
- Songbird deployment.
- BTC, DOGE, or other FAssets.
- Consumer wallet replacement.
- Custody of XRP, FXRP, or FLR.
- New token or incentive system.
- Agent reputation scoring.
- Lending, yield, or liquidation features.
- Telegram, Discord, or email notification integrations.
- Multi-keeper coordination.
- Automated keeper network economics.
- AI-generated explanations.
- General-purpose FAssets analytics.
- Protocol contract upgrades.
- Production security claims.

## 9. Go-to-Market

The initial market is narrow and infrastructure-led. Rhyvoq should reach users through Flare and FAssets developer communities, not broad consumer marketing.

### Hackathon distribution

- Publish the repository with a reproducible Coston2 incident.
- Share the transaction and proof chain in the Flare hackathon group.
- Ask FAssets builders to review the failure modes.
- Publish one technical walkthrough showing the official FDC flow.
- Include a clear contact path for operators and integrators.

### Post-hackathon validation

- Interview FAssets agents and integrators.
- Measure how often incidents need monitoring.
- Test whether operators prefer manual approval or automatic execution.
- Determine whether recovery should be a hosted service, open-source keeper, or SDK.
- Do not build paid infrastructure until operators confirm the problem and acceptable trust model.

### Distribution message

“Rhyvoq turns a documented FAssets redemption-default procedure into a reproducible, verifiable operator flow.”

## Phase 1 Exit Gate

This PRD is complete for review. Phase 2 must not begin until the following are approved:

- Rhyvoq as the working project name, or a replacement name.
- FXRP recovery as the selected product.
- Coston2-only scope.
- Operator-approved execution model.
- The P0 feature set.

After approval, the Planner will create `docs/TASKS.md`, then the Architect and Designer will create the architecture and design specifications.
