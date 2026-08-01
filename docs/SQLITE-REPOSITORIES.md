# SQLite persistence

Task 10 adds `RhyvoqDatabase` using Node 22's built-in `node:sqlite` module.

The schema stores incidents, payment checks, FDC proof requests, and execution records. Large protocol values such as redemption request IDs, UBA amounts, and block numbers are stored as text and converted back to `bigint` at the repository boundary.

The database enforces:

- one incident for each `chain_id`, Asset Manager address, and redemption request ID
- foreign-key ownership for dependent records
- one active prepared, pending, or confirmed execution per incident

The operations table also stores mutation idempotency records with the request key, operation ID, status, response payload, result code, duration, and transaction hash when one is available. This lets a retry return the original result after a process restart instead of submitting a second operation.

The current test suite uses an in-memory database. A file-backed database can be passed to `new RhyvoqDatabase(filename)` when the service wiring is added.
