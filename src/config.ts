import { z } from "zod";

const environmentSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  HOST: z.string().default("127.0.0.1"),
  NETWORK_NAME: z.string().default("Coston2"),
  CHAIN_ID: z.coerce.number().int().positive().default(114),
  EXECUTION_MODE: z.enum(["manual", "testnet_operator_key"]).default("manual"),
  COSTON2_RPC_URL: z.string().url().optional(),
  XRPL_RPC_URL: z.string().url().optional(),
  XRPL_WSS_URL: z.string().url().optional(),
  FDC_API_URL: z.string().url().optional(),
});

export type AppConfig = z.infer<typeof environmentSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return environmentSchema.parse(env);
}

export function providerConfiguration(config: AppConfig) {
  return {
    flareRpcConfigured: Boolean(config.COSTON2_RPC_URL),
    xrplRpcConfigured: Boolean(config.XRPL_RPC_URL || config.XRPL_WSS_URL),
    fdcConfigured: Boolean(config.FDC_API_URL),
  };
}
