# Structured logging and evidence export

Task 20 adds durable operation records to SQLite and a JSON evidence endpoint.

Each mutation operation records:

- operation ID and idempotency key
- incident ID
- state before and after the operation
- duration in milliseconds
- result code and HTTP status
- transaction hash when the response contains one

`GET /incidents/:id/evidence` returns the incident, payment checks, proof metadata, executions, operation records, and protocol event references. It omits the stored proof payload. A receipt-backed transaction is marked as receipt evidence until `RedemptionDefault` event reconciliation is complete.

In production, completed operation records are also emitted as one-line JSON through the injected operation logger. Local tests inject a logger and assert the operation fields without printing credentials or private keys.
