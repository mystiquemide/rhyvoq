import { createPublicClient, defineChain, http } from "viem";

export const COSTON2_CHAIN_ID = 114;

export const coston2 = defineChain({
  id: COSTON2_CHAIN_ID,
  name: "Coston2",
  nativeCurrency: {
    name: "Coston2 FLR",
    symbol: "CFLR",
    decimals: 18,
  },
  rpcUrls: {
    default: {
      http: ["https://coston2-api.flare.network/ext/C/rpc"],
    },
  },
});

export function assertCoston2ChainId(chainId: number): void {
  if (chainId !== COSTON2_CHAIN_ID) {
    throw new Error(`Unsupported RPC chain ID ${chainId}; expected Coston2 chain ID ${COSTON2_CHAIN_ID}`);
  }
}

export async function verifyCoston2Rpc(
  rpcUrl: string,
  chainIdReader?: () => Promise<number>,
): Promise<{ network: "Coston2"; chainId: number }> {
  const client = createPublicClient({
    chain: coston2,
    transport: http(rpcUrl),
  });

  try {
    const chainId = await (chainIdReader ?? (() => client.getChainId()))();
    assertCoston2ChainId(chainId);
    return { network: "Coston2", chainId };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Unsupported RPC chain ID")) {
      throw error;
    }

    throw new Error("Coston2 RPC verification failed");
  }
}
