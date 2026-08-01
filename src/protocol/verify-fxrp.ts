import { createPublicClient, http } from "viem";
import { loadConfig } from "../config.js";
import { coston2, verifyCoston2Rpc } from "../network.js";
import {
  FXRP_ASSET_MANAGER_ABI,
  FXRP_ASSET_MANAGER_COSTON2,
  FXRP_CONTRACT_SOURCES,
  FXRP_TOKEN_COSTON2,
} from "./fxrp.js";

const config = loadConfig();

if (!config.COSTON2_RPC_URL) {
  console.error("COSTON2_RPC_URL is required for FXRP verification");
  process.exit(1);
}

try {
  const network = await verifyCoston2Rpc(config.COSTON2_RPC_URL);
  const client = createPublicClient({
    chain: coston2,
    transport: http(config.COSTON2_RPC_URL),
  });

  const code = await client.getCode({ address: FXRP_ASSET_MANAGER_COSTON2 });
  if (!code || code === "0x") {
    throw new Error("No deployed bytecode found at the Coston2 FXRP Asset Manager address");
  }

  const [fAsset, controller, controllerAttached, emergencyPaused] = await Promise.all([
    client.readContract({
      address: FXRP_ASSET_MANAGER_COSTON2,
      abi: FXRP_ASSET_MANAGER_ABI,
      functionName: "fAsset",
    }),
    client.readContract({
      address: FXRP_ASSET_MANAGER_COSTON2,
      abi: FXRP_ASSET_MANAGER_ABI,
      functionName: "assetManagerController",
    }),
    client.readContract({
      address: FXRP_ASSET_MANAGER_COSTON2,
      abi: FXRP_ASSET_MANAGER_ABI,
      functionName: "controllerAttached",
    }),
    client.readContract({
      address: FXRP_ASSET_MANAGER_COSTON2,
      abi: FXRP_ASSET_MANAGER_ABI,
      functionName: "emergencyPaused",
    }),
  ]);

  if (fAsset.toLowerCase() !== FXRP_TOKEN_COSTON2.toLowerCase()) {
    throw new Error(`Unexpected FXRP token address ${fAsset}`);
  }

  console.log(JSON.stringify({
    ...network,
    assetManager: FXRP_ASSET_MANAGER_COSTON2,
    fAsset,
    expectedFAsset: FXRP_TOKEN_COSTON2,
    assetManagerController: controller,
    controllerAttached,
    emergencyPaused,
    bytecodePresent: true,
    sources: FXRP_CONTRACT_SOURCES,
  }));
} catch (error) {
  console.error(error instanceof Error ? error.message : "FXRP verification failed");
  process.exit(1);
}
