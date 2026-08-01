import { z } from "zod";

const environmentSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  HOST: z.string().default("127.0.0.1"),
  NETWORK_NAME: z.string().default("Coston2"),
  CHAIN_ID: z.coerce.number().int().positive().default(114),
  EXECUTION_MODE: z.enum(["manual", "testnet_operator_key"]).default("manual"),
  DATABASE_PATH: z.string().min(1).default("./data/rhyvoq.db"),
  LOG_OPERATIONS: z.enum(["true", "false"]).transform((value) => value === "true").default(true),
  COSTON2_RPC_URL: z.string().url().optional(),
  XRPL_RPC_URL: z.string().url().optional(),
  XRPL_WSS_URL: z.string().url().optional(),
  FDC_API_URL: z.string().url().optional(),
  FDC_DA_URL: z.string().url().optional(),
  FDC_API_KEY: z.string().min(1).optional(),
  OPERATOR_ADDRESS: z.string().regex(/^0x[a-fA-F0-9]{40}$/).optional(),
  OPERATOR_PRIVATE_KEY: z.string().regex(/^0x[a-fA-F0-9]{64}$/).optional(),
}).superRefine((values, context) => {
  if (values.NETWORK_NAME !== "Coston2") {
    context.addIssue({
      code: "custom",
      path: ["NETWORK_NAME"],
      message: "must be Coston2 for the MVP",
    });
  }

  if (values.CHAIN_ID !== 114) {
    context.addIssue({
      code: "custom",
      path: ["CHAIN_ID"],
      message: "must be 114 for Coston2",
    });
  }

  const fdcEndpointConfigured = Boolean(values.FDC_API_URL || values.FDC_DA_URL);
  if (fdcEndpointConfigured !== Boolean(values.FDC_API_KEY)) {
    context.addIssue({
      code: "custom",
      path: [fdcEndpointConfigured ? "FDC_API_KEY" : "FDC_API_URL"],
      message: "FDC_API_URL or FDC_DA_URL and FDC_API_KEY must be configured together",
    });
  }

  if (values.EXECUTION_MODE !== "testnet_operator_key") {
    return;
  }

  if (!values.OPERATOR_ADDRESS) {
    context.addIssue({
      code: "custom",
      path: ["OPERATOR_ADDRESS"],
      message: "is required when EXECUTION_MODE is testnet_operator_key",
    });
  }

  if (!values.OPERATOR_PRIVATE_KEY) {
    context.addIssue({
      code: "custom",
      path: ["OPERATOR_PRIVATE_KEY"],
      message: "is required when EXECUTION_MODE is testnet_operator_key",
    });
  }
});

type ParsedEnvironment = z.infer<typeof environmentSchema>;
export type AppConfig = Omit<ParsedEnvironment, "FDC_API_KEY" | "OPERATOR_PRIVATE_KEY">;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const result = environmentSchema.safeParse(env);

  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join(".") || "environment");
    throw new Error(`Invalid environment configuration: ${[...new Set(fields)].join(", ")}`);
  }

  const {
    FDC_API_KEY: _fdcApiKey,
    OPERATOR_PRIVATE_KEY: _operatorPrivateKey,
    ...safeConfig
  } = result.data;

  return safeConfig;
}

export function providerConfiguration(config: AppConfig) {
  return {
    flareRpcConfigured: Boolean(config.COSTON2_RPC_URL),
    xrplRpcConfigured: Boolean(config.XRPL_RPC_URL || config.XRPL_WSS_URL),
    fdcConfigured: Boolean(config.FDC_API_URL || config.FDC_DA_URL),
  };
}
