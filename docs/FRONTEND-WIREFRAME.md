# Rhyvoq Frontend Wireframe

Status: frontend handoff
Scope: Coston2 FXRP redemption recovery console
Screen count: 5 total, 1 public entry screen and 4 operational screens

Rhyvoq is an incident response console. The interface leads with the missed redemption, its evidence, the next allowed action, and the final onchain result.

## Product flow

```text
Landing
   |
   v
Incident Queue
   |
   v
Incident Detail
   |
   v
Execution Review
   |
   v
Confirmation and Evidence
```

## Shared rules

- Show `Coston2` and chain ID `114` in the shell at all times.
- Use green only after a confirmed receipt or `RedemptionDefault` event.
- Use amber for pending provider, proof, wallet, or transaction states.
- Use red only for a confirmed failure or rejected action.
- Use monospace text for request IDs, transaction hashes, contract addresses, references, and deadlines.
- Keep one primary action visible for the current incident state.
- Never request a seed phrase or private key in the browser.
- Wallet connection is a modal or inline state, not a separate screen.

## 1. Landing / product entry

Route: `/`

### Hero

```text
┌──────────────────────────────────────────────────────────────┐
│ RHYVOQ                                      Coston2  ●       │
├──────────────────────────────────────────────────────────────┤
│                                                              │
│ Recover missed FXRP redemptions                              │
│                                                              │
│ Monitor deadlines, verify XRP payments, collect FDC proof,  │
│ and review the protocol default action from one console.    │
│                                                              │
│ [Open incident console]                                      │
│                                                              │
├──────────────────────────────────────────────────────────────┤
│ redemption request → payment evidence → FDC proof → result  │
└──────────────────────────────────────────────────────────────┘
```

### Sections

- Network status from `GET /health`.
- Short explanation of the FXRP redemption-default workflow.
- Coston2 Asset Manager address and explorer link.
- Link to the recorded product run and repository evidence.

### Cards

- `Flare`: RPC and Asset Manager connection.
- `XRPL`: payment provider connection.
- `FDC`: verifier and DA connection.
- `Operator`: wallet connection is required only at signing.

### Social proof

Use recorded Coston2 request IDs, proof rounds, transaction hashes, and explorer links. Do not show invented usage numbers.

### Final CTA

`Open incident console`

### States

- RPC unavailable: show the expected Coston2 network and a retry action.
- Provider unavailable: show the affected provider without claiming the console is ready.
- Loading: `Checking Coston2 services`.

## 2. Incident queue

Route: `/incidents`

### Hero

```text
┌──────────────────────────────────────────────────────────────┐
│ RHYVOQ / INCIDENTS                         Coston2  ●       │
│ [Sync Coston2]                              [Operator]       │
├──────────────────────────────────────────────────────────────┤
│ Search request ID or agent vault     [All statuses ▼]       │
└──────────────────────────────────────────────────────────────┘
```

### Sections

- Urgent incidents, sorted by deadline state.
- All incidents with status and last update.
- Sync controls for `POST /ingest`.

### Cards

```text
┌────────┬──────────────┬──────────┬──────────┬────────────┐
│ ID     │ Agent        │ Deadline │ Proof    │ NEXT       │
├────────┼──────────────┼──────────┼──────────┼────────────┤
│ #90003 │ 0x8a...      │ Eligible │ Pending  │ Check XRP  │
│ #90002 │ 0x8a...      │ Passed   │ Confirmed│ Review     │
│ #90001 │ 0x8a...      │ Failed   │ Failed   │ Retry      │
└────────┴──────────────┴──────────┴──────────┴────────────┘
```

Each row uses data from `GET /incidents` and opens `/incidents/:id`.

### Social proof

Show the count of indexed incidents, latest Coston2 block, and last sync time from a real backend response.

### Final CTA

`Open incident`

### Empty and error states

- Empty: `No redemption incidents found on Coston2.`
- Fixture action: available only in clearly labelled testnet development mode.
- Sync failure: show the provider error and keep existing records visible.

## 3. Incident detail and workflow

Route: `/incidents/:id`

### Hero

```text
┌──────────────────────────────────────────────────────────────┐
│ ← INCIDENT #90000002                         Coston2  ●      │
├──────────────────────────────────────────────────────────────┤
│ PROOF CONFIRMED                                              │
│ Redemption request is ready for operator review.             │
└──────────────────────────────────────────────────────────────┘
```

### Sections

- Request identity and protocol state.
- Both redemption deadlines.
- XRP payment details and matching result.
- FDC request, submission, round, and proof state.
- Execution history and next permitted action.
- Evidence export link.

### Cards

```text
┌──────────────────────────┐  ┌────────────────────────────┐
│ REQUEST                  │  │ DEADLINES                  │
│ Request ID: 90000002    │  │ Block: 19,549,452          │
│ Agent vault: 0x8a...    │  │ Time: Aug 1, 16:34 UTC     │
│ Value: 1,000,000 UBA    │  │ Status: Passed             │
│ Fee: 0 UBA              │  └────────────────────────────┘
└──────────────────────────┘

WORKFLOW
● Redemption discovered
● Payment window passed
● XRP payment checked
● FDC request submitted
● FDC proof confirmed
○ Default action pending

EVIDENCE
XRP destination: rPT1...
Payment reference: 0x5555...
Proof round: 1,413,024
FDC transaction: 0x649f...  [Explorer ↗]
Proof hash: 0x56d5...
```

### Data dependencies

- `GET /incidents/:id`
- `GET /incidents/:id/evidence`
- `POST /incidents/:id/payment-check`
- `POST /incidents/:id/proof-request`
- `POST /incidents/:id/proof-submit`
- `GET /incidents/:id/proof?poll=true`

### Primary action by state

```text
DISCOVERED           → Wait for deadline
PAYMENT_WINDOW_OPEN  → Show deadline status
ELIGIBLE_FOR_PROOF   → Check XRP payment
PAYMENT_FOUND        → No default action, show payment evidence
PROOF_REQUESTED      → Submit or poll FDC proof
PROOF_CONFIRMED      → Review default action
PROOF_FAILED         → Show reason and safe retry path
EXECUTION_READY      → Open execution review
EXECUTION_PENDING    → Wait for receipt
DEFAULT_CONFIRMED    → Open confirmation evidence
EXECUTION_FAILED     → Show failure and re-read chain state
```

### Final CTA

The CTA is state-derived. Only show `Review default` when the proof is confirmed and the incident has passed both deadlines.

## 4. Execution review and wallet approval

Route: `/incidents/:id/review`

### Hero

```text
┌──────────────────────────────────────────────────────────────┐
│ REVIEW DEFAULT ACTION                         Coston2  ●     │
├──────────────────────────────────────────────────────────────┤
│ Confirm the protocol action before signing.                  │
└──────────────────────────────────────────────────────────────┘
```

### Sections

- Exact protocol call.
- Proof and request binding.
- Network and signer authorization.
- Gas estimate and wallet approval.

### Cards

```text
ACTION
Function: redemptionPaymentDefault
Contract: 0xc1Ca...                         [Explorer ↗]
Request ID: 90000002
Native value: 0 CFLR
Estimated gas: Loading...

PROOF
Attestation: ReferencedPaymentNonexistence
Source: testXRP
Voting round: 1,413,024
Proof hash: 0x56d5...

WALLET
Connected: 0xf2De...
Network: Coston2
Operator authorized: Yes
```

### Data dependencies

- `POST /incidents/:id/prepare-default`
- Wallet provider chain ID and address.
- Prepared transaction target, calldata, and native value.

### Wallet and transaction states

- Disconnected: `Connect wallet to continue`.
- Wrong network: `Switch to Coston2`.
- Unauthorized wallet: `This wallet is not the configured operator`.
- Preparing: `Re-reading redemption state and validating proof`.
- Ready: `Open wallet to sign`.
- Rejected: retain the incident and show `Signing was cancelled`.
- Submitted: route to confirmation screen.

### Final CTA

`Open wallet to sign`

The UI must show the final confirmation step before the wallet opens. The browser never receives the operator private key.

## 5. Confirmation and evidence

Route: `/incidents/:id/confirmation`

### Hero

```text
┌──────────────────────────────────────────────────────────────┐
│ ACTION RESULT                                                │
├──────────────────────────────────────────────────────────────┤
│ TRANSACTION SUBMITTED                                        │
│ The transaction was sent to Coston2.                         │
│ Wait for the receipt and protocol event.                     │
└──────────────────────────────────────────────────────────────┘
```

### Sections

- Transaction lifecycle.
- Receipt and protocol event.
- Incident evidence summary.
- Explorer and export actions.

### Cards

```text
TX HASH
0x91de179c7c5904192252b214b74a...  [Copy] [Explorer ↗]

STATUS
○ Submitted
○ Receipt confirmed
○ RedemptionDefault event confirmed

INCIDENT EVIDENCE
Request ID: 90000002
Proof round: 1,413,024
Block: 33,513,569
Event: RedemptionDefault
```

### Confirmed state

```text
CONFIRMED ONCHAIN
RedemptionDefault event detected.

Receipt: 0x...
Block: 33,513,569
Event: RedemptionDefault
[View explorer] [Export evidence]
```

### Failed state

```text
ACTION FAILED
The protocol did not mark the incident complete.

Reason: TRANSACTION_REVERTED
[Review incident] [Refresh onchain state]
```

### Data dependencies

- `POST /incidents/:id/execute`
- `GET /incidents/:id`
- `GET /incidents/:id/evidence`

### Final CTA

- Pending: `Refresh status`
- Confirmed: `Export evidence`
- Failed: `Review incident`

## Component inventory

- `NetworkBadge`
- `ProviderHealthStrip`
- `IncidentTable`
- `IncidentStatusBadge`
- `DeadlineCard`
- `WorkflowTimeline`
- `PaymentEvidenceCard`
- `ProofEvidenceCard`
- `TransactionCard`
- `PrimaryStateAction`
- `WalletConnectModal`
- `NetworkSwitchPrompt`
- `TransactionStatusPanel`
- `ExplorerLink`
- `EvidenceExportButton`
- `EmptyState`
- `ProviderErrorState`

## Acceptance checks

- A judge can open the console and identify the current incident state within 10 seconds.
- Every state shows one valid primary action or a clear reason for no action.
- The UI never shows green recovery state before a receipt and expected event.
- The UI displays Coston2 and chain ID 114 before signing.
- A proof from another incident cannot reach the review screen.
- A wrong-chain or unauthorized wallet is blocked before signing.
- Pending FDC and transaction states survive refresh through backend reads.
- A reverted transaction remains failed after refresh.
- The confirmation screen links to the actual Coston2 transaction and evidence endpoint.
