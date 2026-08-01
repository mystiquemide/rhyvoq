# Rhyvoq Design Specification

Status: Planned, frontend implementation deferred  
Design principle: incident response console, not a DeFi dashboard

## 1. Product identity

Rhyvoq should feel like a protocol operations tool. The visual language is built around an incident moving through evidence and resolution.

Core visual sequence:

`deadline missed -> evidence collected -> action reviewed -> transaction confirmed`

The interface must make protocol state more prominent than branding.

## 2. Visual system

### Colors

- Ink: `#0B1020`
- Panel: `#131A2A`
- Border: `#273149`
- Text: `#F3F6FA`
- Muted: `#9AA6BA`
- Flare orange: `#F97316`
- Pending amber: `#F59E0B`
- Failure red: `#EF4444`
- Confirmed green: `#22C55E`

Green may appear only after confirmed chain evidence. A pending state must never use success green.

### Typography

- Interface text: Inter or system sans-serif.
- IDs, hashes, timestamps, and contract addresses: IBM Plex Mono or system monospace.
- Main incident status: bold sans-serif, short uppercase label.

### Layout

- Dense but readable operations layout.
- One primary incident column.
- Evidence panel on the right for desktop.
- Responsive single-column flow on mobile.
- No decorative chart grid unless it explains a deadline or state transition.

## 3. Core screens

### Incident list

Shows request ID, agent vault, deadline state, payment state, proof state, and current action. The list must support sorting by urgency.

### Incident detail

Shows the full state machine, deadline values, XRP payment evidence, FDC proof status, transaction status, and the next permitted action.

### Execution review

Shows the exact request ID, contract address, function name, proof reference, chain ID, estimated fee, and signer before approval.

### Confirmation

Shows confirmed event name, transaction hash, block number, explorer link, and a short evidence summary.

## 4. Interaction rules

- Every state has one primary action or a clear reason why no action is available.
- Destructive or irreversible actions require an explicit review step.
- Pending requests cannot be clicked into a second execution flow.
- Error messages name the failed provider or validation rule.
- Wallet connection is requested only when signing is necessary.
- Unsupported networks produce a blocking message with the expected network.
- Gas information appears before wallet confirmation when available.

## 5. Empty, loading, and failure states

Loading labels:

- Reading redemption state
- Checking XRP payment
- Preparing FDC proof
- Waiting for proof confirmation
- Waiting for transaction receipt
- Confirming protocol event

Empty state:

“No redemption incidents found on Coston2. Load a labelled fixture or wait for a new request.”

Failure state:

“Action failed. The protocol state was not marked complete. Review the reason and retry only after the state is re-read.”

## 6. Screenshot requirements

The final submission needs:

- incident list with Coston2 label
- missed deadline detail
- proof-ready state
- execution review screen
- confirmed transaction state
- rejected duplicate execution

## 7. Frontend gate

Frontend implementation begins only after the backend passes:

- unit tests
- integration tests
- curl smoke tests
- at least one Coston2 read path
- proof request construction
- execution guard tests

