import type { Hex } from "viem";
import { createPublicClient, http } from "viem";
import { createAssetManagerReader } from "./protocol/asset-manager-reader.js";
import { coston2 } from "./network.js";
import { FlareFdcDataAvailabilityProvider } from "./providers/fdc-proof.js";
import { createCoston2FdcSubmissionProvider } from "./providers/fdc-submit.js";
import { XrplJsonRpcPaymentProvider } from "./providers/xrpl.js";
import { FlareFdcVerifierProvider as FdcRequestProvider } from "./providers/fdc.js";
import { RedemptionIngestor } from "./ingestion/redemption-ingestor.js";
import { ExecutionService, createCoston2OperatorClients, type ExecutionReceiptLog } from "./services/execution.js";
import { ProofStatePoller } from "./services/proof-poller.js";
import { RhyvoqDatabase } from "./storage/database.js";
import type { AppConfig } from "./config.js";
import type { AppDependencies } from "./app.js";

export interface RuntimeSecrets {
  FDC_API_KEY?: string;
  OPERATOR_PRIVATE_KEY?: string;
}

export function buildDependencies(
  config: AppConfig,
  secrets: RuntimeSecrets = process.env,
): AppDependencies {
  const database = new RhyvoqDatabase(config.DATABASE_PATH);
  const dependencies: AppDependencies = {
    database,
    closeDatabase: true,
  };

  if (config.XRPL_WSS_URL && !config.XRPL_RPC_URL) {
    throw new Error("XRPL_WSS_URL is configured, but the backend currently requires XRPL_RPC_URL");
  }

  if (config.XRPL_RPC_URL) {
    dependencies.paymentProvider = new XrplJsonRpcPaymentProvider(config.XRPL_RPC_URL);
  }

  if (config.FDC_API_URL || config.FDC_DA_URL) {
    if (!secrets.FDC_API_KEY) {
      throw new Error("FDC_API_KEY is required when FDC_API_URL or FDC_DA_URL is configured");
    }
    if (config.FDC_API_URL) {
      dependencies.fdcRequestProvider = new FdcRequestProvider(config.FDC_API_URL, secrets.FDC_API_KEY);
    }
    if (config.FDC_DA_URL) {
      dependencies.proofPoller = new ProofStatePoller(
        database,
        new FlareFdcDataAvailabilityProvider(config.FDC_DA_URL, secrets.FDC_API_KEY),
      );
    }
  }

  if (!config.COSTON2_RPC_URL) {
    if (config.EXECUTION_MODE === "testnet_operator_key") {
      throw new Error("COSTON2_RPC_URL is required for testnet operator execution");
    }
    return dependencies;
  }

  const publicClient = createPublicClient({
    chain: coston2,
    transport: http(config.COSTON2_RPC_URL),
  });
  const reader = createAssetManagerReader(publicClient);
  dependencies.assetManagerReader = reader;
  dependencies.redemptionIngestor = new RedemptionIngestor(database, reader);

  if (config.EXECUTION_MODE === "testnet_operator_key") {
    if (!config.OPERATOR_ADDRESS || !secrets.OPERATOR_PRIVATE_KEY) {
      throw new Error("OPERATOR_ADDRESS and OPERATOR_PRIVATE_KEY are required for testnet operator execution");
    }
    const clients = createCoston2OperatorClients({
      rpcUrl: config.COSTON2_RPC_URL,
      privateKey: secrets.OPERATOR_PRIVATE_KEY as Hex,
      operatorAddress: config.OPERATOR_ADDRESS as `0x${string}`,
    });
    dependencies.executionService = new ExecutionService({
      mode: "testnet_operator_key",
      chain: clients.chain,
      wallet: clients.wallet,
      operatorAddress: config.OPERATOR_ADDRESS as `0x${string}`,
    });
    if (config.FDC_API_URL) {
      dependencies.fdcSubmissionProvider = createCoston2FdcSubmissionProvider({
        rpcUrl: config.COSTON2_RPC_URL,
        privateKey: secrets.OPERATOR_PRIVATE_KEY as Hex,
        operatorAddress: config.OPERATOR_ADDRESS as `0x${string}`,
      });
    }
  } else {
    dependencies.executionService = new ExecutionService({
      mode: "manual",
      chain: {
        getChainId: () => publicClient.getChainId(),
        waitForTransactionReceipt: async (input) => {
          const receipt = await publicClient.waitForTransactionReceipt(input);
          return {
            status: receipt.status,
            blockNumber: receipt.blockNumber,
            logs: receipt.logs.map((log): ExecutionReceiptLog => ({
              address: log.address,
              data: log.data,
              topics: [...log.topics] as Hex[],
            })),
          };
        },
      },
    });
  }

  return dependencies;
}
