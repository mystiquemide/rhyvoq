# SQLite persistence

Task 10 adds `RhyvoqDatabase` using Node 22's built-in `node:sqlite` module.

The schema stores incidents, payment checks, FDC proof requests, execution records, and mutation operations. Large protocol values such as redemption request IDs, UBA amounts, fees, and block numbers are stored as text and converted back to `bigint` at the repository boundary.

The database enforces:

- one incident for each `chain_id`, Asset Manager address, and redemption request ID
- foreign-key ownership for dependent records
- one active prepared, pending, or confirmed execution per incident

The operations table also stores mutation idempotency records with the request key, operation ID, status, response payload, result code, duration, and transaction hash when one is available. This lets a retry return the original result after a process restart instead of submitting a second operation.

The runtime uses the `DATABASE_PATH` file from configuration. Tests may pass `:memory:` explicitly. Existing databases receive the `fee_uba` column through the startup migration with a zero default for records created before fee capture was added.
