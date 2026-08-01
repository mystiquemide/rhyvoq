# FXRP contract verification

Task 6 verifies the Coston2 FXRP Asset Manager and the minimum ABI needed for the backend read adapter.

## Official Coston2 addresses

- FXRP Asset Manager: `0xc1Ca88b937d0b528842F95d5731ffB586f4fbDFA`
- FTestXRP token: `0x0b6A3645c240605887a5532109323A3E12273dc7`
- Asset Manager Controller: `0x1C772F700308aF4c13897cc7b9c41EFfB82c50C0`

Flare's address guide recommends resolving protocol addresses through the Contract Registry in application code. The static Coston2 addresses above are used as an explicit verification fixture for this backend milestone.

## Verified ABI surface

The adapter includes these read functions:

- `fAsset()`
- `assetManagerController()`
- `controllerAttached()`
- `emergencyPaused()`

It also includes the official `RedemptionRequested` and `RedemptionDefault` event signatures. The default transaction builder remains a later task because `redemptionPaymentDefault` takes a structured FDC proof.

## Verification command

```sh
COSTON2_RPC_URL=https://coston2-api.flare.network/ext/C/rpc pnpm verify:fxrp
```

The command checks chain ID 114, deployed bytecode, the onchain FXRP token address, controller address, attachment state, and pause state.

## Official sources

- [Asset Manager address and Contract Registry guide](https://dev.flare.network/fassets/developer-guides/fassets-asset-manager-address-contracts-registry)
- [FAssets deployed contracts](https://dev.flare.network/fassets/reference)
- [IAssetManager reference](https://dev.flare.network/fassets/reference/IAssetManager)
- [IAssetManagerEvents reference](https://dev.flare.network/fassets/reference/IAssetManagerEvents)
