import { loadConfig } from "./config.js";
import { verifyCoston2Rpc } from "./network.js";

const config = loadConfig();

if (!config.COSTON2_RPC_URL) {
  console.error("COSTON2_RPC_URL is required for network verification");
  process.exit(1);
}

try {
  const result = await verifyCoston2Rpc(config.COSTON2_RPC_URL);
  console.log(JSON.stringify(result));
} catch (error) {
  console.error(error instanceof Error ? error.message : "Coston2 RPC verification failed");
  process.exit(1);
}
