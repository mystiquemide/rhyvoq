import { createPublicClient, http } from "viem";
import { loadConfig } from "../config.js";
import { coston2, verifyCoston2Rpc } from "../network.js";
import { createAssetManagerReader } from "./asset-manager-reader.js";

function parseBlock(value: string | undefined, fallback: bigint): bigint {
  if (value === undefined) {
    return fallback;
  }

  try {
    const parsed = BigInt(value);
    if (parsed < 0n) {
      throw new Error();
    }
    return parsed;
  } catch {
    throw new Error(`Invalid block or request ID: ${value}`);
  }
}

const config = loadConfig();

if (!config.COSTON2_RPC_URL) {
  console.error("COSTON2_RPC_URL is required for Asset Manager reader verification");
  process.exit(1);
}

try {
  const network = await verifyCoston2Rpc(config.COSTON2_RPC_URL);
  const client = createPublicClient({
    chain: coston2,
    transport: http(config.COSTON2_RPC_URL),
  });
  const latestBlock = await client.getBlockNumber();
  const toBlock = parseBlock(process.env.TO_BLOCK, latestBlock);
  const fromBlock = parseBlock(process.env.FROM_BLOCK, toBlock > 29n ? toBlock - 29n : 0n);
  const reader = createAssetManagerReader(client);
  const events = await reader.getRedemptionRequestedEvents(fromBlock, toBlock);
  const requestId = process.env.REQUEST_ID
    ? parseBlock(process.env.REQUEST_ID, 0n)
    : undefined;
  const state = requestId === undefined
    ? undefined
    : await reader.getRedemptionRequestState(requestId);

  console.log(JSON.stringify({
    ...network,
    fromBlock: fromBlock.toString(),
    toBlock: toBlock.toString(),
    eventCount: events.length,
    latestEvent: events.at(-1) ?? null,
    requestState: state ?? null,
  }, (_, value) => typeof value === "bigint" ? value.toString() : value));
} catch (error) {
  console.error(error instanceof Error ? error.message : "Asset Manager reader verification failed");
  process.exit(1);
}
