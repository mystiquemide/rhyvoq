# Rhyvoq

Rhyvoq is an FXRP redemption failure recovery operator for Flare.

It monitors redemption requests, checks the XRP payment window, prepares the FDC non-payment proof, and submits the documented redemption-default action for an authorized operator.

Status: backend runtime baseline complete, testnet evidence still pending
Network: Coston2  
Track: Flare Summer Signal, Interoperable Asset Products

## Current phase

The backend is wired first. Frontend work remains deferred until the configured provider flow and Coston2 evidence are reviewed.

## Documents

- [Product requirements](docs/PRD.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Design specification](docs/DESIGN.md)
- [Task plan](docs/TASKS.md)
- [Project memory](memory.md)

## Evidence policy

Rhyvoq must never claim a recovery, proof, or transaction without a real receipt, protocol event, or clearly labelled testnet fixture. Testnet behavior and simulated dependencies will be labelled in the product and documentation.

## Local setup

Copy `.env.example` to `.env` and never commit the resulting file. `DATABASE_PATH` defaults to `./data/rhyvoq.db`, and `LOG_OPERATIONS=true` prints structured mutation records for a testnet demo.

Run the backend checks with `pnpm test`, `pnpm typecheck`, and `pnpm build`. Start the API with `pnpm start`, then use the routes in [Architecture](docs/ARCHITECTURE.md) with curl. The fixture endpoint is labelled and intended for local or testnet testing only.

When `COSTON2_RPC_URL` is configured, verify the network before starting provider work:

`pnpm verify:network`

The command must return Coston2 chain ID `114`.

Verify the official Coston2 FXRP Asset Manager and token configuration:

`pnpm verify:fxrp`

## Curl smoke flow

Check health:

`curl http://127.0.0.1:3000/health`

Load a labelled local fixture:

`curl -X POST http://127.0.0.1:3000/fixtures/redemption -H 'content-type: application/json' -H 'idempotency-key: fixture-1' -d '{}'`

For a configured Coston2 node, ingest real `RedemptionRequested` events and classify their deadline:

`curl -X POST http://127.0.0.1:3000/ingest -H 'content-type: application/json' -H 'idempotency-key: ingest-1' -d '{"fromBlock":"1000","toBlock":"1030","currentUnderlyingBlock":"1030","currentUnderlyingTimestamp":"1700000200"}'`

The payment, FDC proof, prepare, and execute routes require their corresponding provider settings. `POST /incidents/:id/proof-submit` broadcasts only the FDC attestation request and records its receipt. Manual mode never broadcasts a redemption-default transaction. Testnet operator mode also requires an allowlisted operator key. Configure `FDC_API_URL` for the verifier and `FDC_DA_URL` for the Coston2 DA Layer.

## Verified toolchain

Recorded on the backend start checkpoint:

- Node.js `v22.23.0`
- npm `10.9.8`
- pnpm `11.8.0`
- curl `8.5.0`
- Docker `29.1.3`
- GitHub CLI `2.45.0`
- Git `2.43.0`

TypeScript is installed as a project dependency rather than globally.

## License

MIT. See [LICENSE](LICENSE).
