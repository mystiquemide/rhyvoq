# Rhyvoq

Rhyvoq is an FXRP redemption failure recovery operator for Flare.

It monitors redemption requests, checks the XRP payment window, prepares the FDC non-payment proof, and submits the documented redemption-default action for an authorized operator.

Status: backend tasks 1 through 20 complete
Network: Coston2  
Track: Flare Summer Signal, Interoperable Asset Products

## Current phase

Backend implementation and verification are complete through Task 20. Frontend work remains deferred until the backend demo and testnet evidence are reviewed.

## Documents

- [Product requirements](docs/PRD.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Design specification](docs/DESIGN.md)
- [Task plan](docs/TASKS.md)
- [Project memory](memory.md)

## Evidence policy

Rhyvoq must never claim a recovery, proof, or transaction without a real receipt, protocol event, or clearly labelled testnet fixture. Testnet behavior and simulated dependencies will be labelled in the product and documentation.

## Local setup

Backend setup instructions will be added after the architecture and task plan are approved. Copy `.env.example` to `.env` and never commit the resulting file.

Run the backend checks with `pnpm test` and `pnpm build`. Start the API with `pnpm start`, then use the routes in [Architecture](docs/ARCHITECTURE.md) with curl. The fixture endpoint is labelled and intended for local or testnet testing only.

When `COSTON2_RPC_URL` is configured, verify the network before starting provider work:

`pnpm verify:network`

The command must return Coston2 chain ID `114`.

Verify the official Coston2 FXRP Asset Manager and token configuration:

`pnpm verify:fxrp`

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

To be selected before the first public release.
