# Rhyvoq Architecture

Status: Phase 2 planning  
Target network: Coston2  
Backend first: Yes  
Frontend implementation: Deferred until backend verification passes

## 1. Architecture decision

Rhyvoq is a backend-led incident workflow around the existing Flare FAssets Asset Manager and Flare Data Connector. The MVP will not deploy a replacement protocol contract and will not custody XRP or FXRP.

The backend owns monitoring, state reconciliation, XRP payment verification, FDC request preparation, operator authorization, and evidence generation. The existing Flare protocol owns proof validation, collateral compensation, and the final `RedemptionDefault` state.

The implementation uses TypeScript on Node.js with Fastify, `viem`, Zod, and SQLite for local persistence. The server composition root builds the configured Coston2, XRPL, FDC, ingestion, proof, and execution adapters. The database defaults to a durable file path, while tests may pass `:memory:` explicitly.

The execution service accepts a verified request state and FDC proof, rebuilds the exact `redemptionPaymentDefault` calldata, and runs the invariant checks again immediately before signing. Manual mode returns the transaction request only. Testnet operator-key mode requires a Coston2 chain ID, a configured operator address, and a signing wallet whose derived address matches that allowlist.

## 2. System boundaries

### Rhyvoq owns

- Coston2 configuration validation.
- `RedemptionRequested` event ingestion.
- Incident persistence.
- Deadline classification.
- XRP payment lookup and memo matching.
- FDC attestation request creation, submission, and polling.
- Operator authorization and execution locks.
- Transaction submission when testnet execution mode is enabled.
- Honest status reconciliation.
- JSON API and curl-testable workflows.

### Flare owns

- Asset Manager contract state.
- FDC attestation verification.
- Eligibility checks inside `redemptionPaymentDefault`.
- Compensation and collateral effects.
- `RedemptionDefault` event emission.

### XRP Ledger provider owns

- Transaction lookup.
- Destination, amount, ledger range, and memo data.
- Payment existence or non-existence input used for FDC preparation.

### Operator owns

- Final transaction approval in manual mode.
- The restricted Coston2 signing key in testnet operator-key mode.
- Reviewing incident evidence before execution.

## 3. Runtime components

```text
Flare Coston2
  Asset Manager events and state
        |
        v
Rhyvoq Watcher ---> Incident Store <--- API clients and operator
        |                   |
        v                   v
XRPL Provider       FDC Request Provider
        |                   |
        +----------> Proof Store
                            |
                            v
                    Execution Service
                            |
                            v
                 AssetManager.redemptionPaymentDefault
                            |
                            v
                   Coston2 receipt and event
```

## 4. State model

An incident is keyed by `chainId`, `assetManagerAddress`, and `redemptionRequestId`.

```text
DISCOVERED
  -> PAYMENT_WINDOW_OPEN
  -> PAYMENT_FOUND
  -> ELIGIBLE_FOR_PROOF
  -> PROOF_REQUESTED
  -> PROOF_CONFIRMED
  -> EXECUTION_READY
  -> EXECUTION_PENDING
  -> DEFAULT_CONFIRMED

Any active state can move to:
  INVALID_DATA
  PAYMENT_CHECK_FAILED
  PROOF_FAILED
  EXECUTION_FAILED
```

The backend may retry provider work, but it must not skip protocol state checks. `DEFAULT_CONFIRMED` requires a transaction receipt and the expected protocol event or a direct onchain state confirmation.

## 5. Data model

### incidents

- `id`
- `chain_id`
- `asset_manager_address`
- `redemption_request_id`
- `agent_vault`
- `redeemer`
- `underlying_address`
- `payment_reference`
- `value_uba`
- `fee_uba`
- `first_underlying_block`
- `last_underlying_block`
- `last_underlying_timestamp`
- `status`
- `source_tx_hash`
- `created_at`
- `updated_at`

Unique constraint: `chain_id + asset_manager_address + redemption_request_id`.

### payment_checks

- `id`
- `incident_id`
- `provider`
- `matched`
- `transaction_hash`
- `checked_at`
- `raw_reference`
- `error_code`

### proof_requests

- `id`
- `incident_id`
- `attestation_type`
- `request_payload_hash`
- `request_id`
- `voting_round_id`
- `request_bytes`
- `submission_tx_hash`
- `submitted_at`
- `submission_block_timestamp`
- `status`
- `proof_payload_hash`
- `created_at`
- `updated_at`

### executions

- `id`
- `incident_id`
- `executor_address`
- `mode`
- `tx_hash`
- `status`
- `failure_code`
- `submitted_at`
- `confirmed_at`

Unique constraint: one active execution per incident.

## 6. Provider interfaces

Provider interfaces must isolate external SDKs from domain logic.

```ts
interface FlareAssetManager {
  getRedemptionRequestedEvents(fromBlock: bigint, toBlock: bigint): Promise<RedemptionRequested[]>;
  getRedemptionState(requestId: bigint): Promise<RedemptionState>;
  buildRedemptionPaymentDefault(requestId: bigint, proof: Hex): Promise<TransactionRequest>;
  readDefaultEvent(txHash: Hex): Promise<RedemptionDefault | null>;
}

interface XrplPaymentProvider {
  findMatchingPayment(input: PaymentSearchInput): Promise<PaymentMatch>;
}

interface FdcProvider {
  createReferencedPaymentNonexistence(input: FdcRequestInput): Promise<ProofRequestHandle>;
  getProof(handle: ProofRequestHandle): Promise<ProofResult>;
}

interface TransactionExecutor {
  prepare(request: TransactionRequest): Promise<PreparedExecution>;
  execute(request: TransactionRequest): Promise<SubmittedExecution>;
  waitForConfirmation(txHash: Hex): Promise<ConfirmedExecution>;
}
```

The exact ABI types and FDC SDK methods must be checked against installed packages and official Flare documentation. No guessed SDK method names may enter production code.

## 7. API contract

### `GET /health`

Returns service health, configured chain ID, provider reachability, and execution mode. It must not reveal secrets.

### `GET /incidents`

Returns paginated incident summaries with status and deadlines.

### `POST /ingest`

Reads `RedemptionRequested` events from the configured Coston2 Asset Manager reader and stores them idempotently. The request also supplies the current underlying block and timestamp so the deadline classifier can advance newly ingested incidents.

### `GET /incidents/:id`

Returns the full incident evidence record, including payment, proof, execution, and explorer links.

### `POST /incidents/:id/payment-check`

Checks the XRPL payment conditions and stores the result.

### `POST /incidents/:id/proof-request`

Validates eligibility and creates the FDC request.

### `POST /incidents/:id/proof-submit`

Submits a prepared FDC request through the Coston2 FDC Hub, records the receipt and voting round, and does not submit a redemption default.

### `GET /incidents/:id/proof`

Returns proof request status and proof metadata. Sensitive provider credentials are never returned.

### `POST /incidents/:id/prepare-default`

Re-reads onchain state, validates the proof, and returns the exact transaction request without submitting it.

### `POST /incidents/:id/execute`

Submits the prepared transaction only when the configured execution mode and authorization rules allow it.

### `GET /incidents/:id/evidence`

Exports the incident, payment checks, proof metadata, execution receipts, state transitions, and protocol event evidence without returning raw provider credentials or the stored proof payload.

### `POST /fixtures/redemption`

Development and testnet-only endpoint for loading a labelled fixture. Disabled in production mode.

All mutation endpoints return an operation ID and current state. They are idempotent by incident and operation key.

The current backend exposes these routes through Fastify and composes provider clients from environment configuration. A fixture is explicitly marked in its response. Manual execution returns calldata without broadcasting, and testnet execution requires the Asset Manager reader, operator credentials, and execution service.

## 8. Security model

- No seed phrase input.
- No XRP or FXRP custody.
- Coston2-only execution allowlist.
- Contract address allowlist.
- Restricted operator account.
- Idempotency keys on mutation endpoints.
- Database lock before execution.
- Re-read chain state before signing.
- Never trust frontend status.
- Never display success without receipt or event evidence.
- Never log private keys, raw provider credentials, or full signed transactions containing secrets.
- Fixtures visibly labelled in API responses and UI.

## 9. Execution modes

### Manual mode

The backend prepares the transaction request. A wallet client signs and submits it. This is the preferred product mode.

### Testnet operator-key mode

The backend submits through a restricted, funded Coston2 operator key supplied through the environment. This mode exists for curl-based end-to-end verification and must be disabled by default.

## 10. Observability

Every operation logs:

- operation ID
- incident ID
- current state
- provider name
- duration
- result code
- transaction hash when available

Logs must be structured JSON in production mode and readable text in local development.

The API also exposes the same operation records through the incident detail and evidence routes. A transaction receipt is labelled as receipt evidence until the expected `RedemptionDefault` event or direct state confirmation has been reconciled.

## 11. Failure handling

- Provider timeout: retain the prior state and expose retryable error.
- Invalid payment match: retain incident and mark `PAYMENT_CHECK_FAILED`.
- FDC request rejection: store provider reason and allow safe retry.
- Transaction revert: record receipt and revert reason when available.
- Process restart: rebuild pending state from SQLite and chain reads.
- Duplicate request: return the existing operation rather than create a second one.

Mutation requests reserve a durable SQLite operation key before provider work. A completed request replays its stored response, an in-flight duplicate gets a conflict response, and execution requests also pass through a per-incident in-process lock. The executions table retains its partial unique index as the persistence-level guard.

## 12. Architecture acceptance gates

Before frontend work begins:

- Coston2 RPC read succeeds.
- Asset Manager address and ABI are verified.
- A real or labelled fixture creates an incident.
- Deadline calculations pass boundary tests.
- XRPL payment matching passes positive and negative fixtures.
- FDC request construction is reproducible.
- `prepare-default` returns a valid transaction request.
- `execute` is protected by network, permission, and replay checks.
- Curl tests cover health, ingestion, payment, proof, prepare, execute, and failure states.
