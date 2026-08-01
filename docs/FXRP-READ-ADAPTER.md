# FXRP Asset Manager read adapter

Task 7 adds a typed backend reader for the Coston2 FXRP Asset Manager.

## Adapter behavior

- Reads `RedemptionRequested` logs and normalizes all event fields plus block, transaction, and log metadata.
- Reads `redemptionRequestInfo(uint256)` and maps the protocol status enum to a named status.
- Splits log queries into 30-block chunks because the Coston2 RPC rejects larger `eth_getLogs` ranges.
- Rejects incomplete event logs and unknown protocol status codes.

## Reproducible verification

Scan the latest 30 blocks:

```sh
COSTON2_RPC_URL=https://coston2-api.flare.network/ext/C/rpc pnpm verify:reader
```

Override the range or inspect a request state:

```sh
COSTON2_RPC_URL=https://coston2-api.flare.network/ext/C/rpc \
FROM_BLOCK=33509202 TO_BLOCK=33510201 REQUEST_ID=42598332 \
pnpm verify:reader
```
