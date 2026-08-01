import { decodeEventLog, type Address, type Hex } from "viem";
import {
  createPublicClient,
  createWalletClient,
  http,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { buildRedemptionPaymentDefaultTransaction, type RedemptionPaymentDefaultTransaction, type ReferencedPaymentNonexistenceProof } from "../protocol/default-transaction.js";
import { assertDefaultExecutionInvariants, type DefaultExecutionInvariantInput, type ExpectedPaymentWindow, type ExecutionStatus as ProtocolExecutionStatus } from "../protocol/invariants.js";
import { FXRP_ASSET_MANAGER_ABI } from "../protocol/fxrp.js";
import { COSTON2_CHAIN_ID, coston2 } from "../network.js";

export interface ExecutionReceiptLog {
  address: Address;
  data: Hex;
  topics: Hex[];
}

export interface ExecutionChain {
  getChainId(): Promise<number>;
  waitForTransactionReceipt(input: { hash: Hex }): Promise<{
    status: "success" | "reverted";
    blockNumber: bigint;
    logs: ExecutionReceiptLog[];
  }>;
}

export interface ExecutionWallet {
  address: Address;
  sendTransaction(input: {
    to: Address;
    data: Hex;
    value: bigint;
    chainId: number;
  }): Promise<Hex>;
}

export interface ExecutionContext {
  chainId: number;
  assetManager: Address;
  requestId: bigint;
  requestState: DefaultExecutionInvariantInput["requestState"];
  proof: ReferencedPaymentNonexistenceProof;
  expectedPayment: ExpectedPaymentWindow;
  executionStatus: ProtocolExecutionStatus;
}

export interface RedemptionDefaultProtocolEvent {
  name: "RedemptionDefault";
  requestId: bigint;
  agentVault: Address;
  redeemer: Address;
  redemptionAmountUBA: bigint;
  redeemedVaultCollateralWei: bigint;
  redeemedPoolCollateralWei: bigint;
}

export interface PreparedExecution {
  status: "PREPARED";
  network: { name: "Coston2"; chainId: number };
  transaction: RedemptionPaymentDefaultTransaction;
}

export type SubmittedExecution =
  | {
      status: "CONFIRMED";
      txHash: Hex;
      blockNumber: bigint;
      protocolEvent: RedemptionDefaultProtocolEvent;
    }
  | {
      status: "FAILED";
      txHash: Hex;
      blockNumber: bigint;
      failureCode: "TRANSACTION_REVERTED" | "PROTOCOL_EVENT_MISSING";
    };

export interface ExecutionServiceOptions {
  mode: "manual" | "testnet_operator_key";
  chain: ExecutionChain;
  wallet?: ExecutionWallet;
  operatorAddress?: Address;
}

function assertTransactionTarget(
  transaction: RedemptionPaymentDefaultTransaction,
  assetManager: Address,
): void {
  if (transaction.to.toLowerCase() !== assetManager.toLowerCase()) {
    throw new Error("Prepared transaction target does not match the verified Asset Manager");
  }
  if (transaction.value !== 0n) {
    throw new Error("FXRP redemption default transaction must not send native value");
  }
  if (transaction.data === "0x") {
    throw new Error("Prepared transaction calldata is empty");
  }
}

function readRedemptionDefaultEvent(
  logs: ExecutionReceiptLog[],
  assetManager: Address,
  requestId: bigint,
): RedemptionDefaultProtocolEvent | null {
  for (const log of logs) {
    if (log.address.toLowerCase() !== assetManager.toLowerCase() || log.topics.length < 4) {
      continue;
    }
    try {
      const decoded = decodeEventLog({
        abi: FXRP_ASSET_MANAGER_ABI,
        eventName: "RedemptionDefault",
        data: log.data,
        topics: log.topics as [Hex, ...Hex[]],
      });
      const args = decoded.args as {
        agentVault: Address;
        redeemer: Address;
        requestId: bigint;
        redemptionAmountUBA: bigint;
        redeemedVaultCollateralWei: bigint;
        redeemedPoolCollateralWei: bigint;
      };
      if (args.requestId !== requestId) {
        continue;
      }
      return {
        name: "RedemptionDefault",
        requestId: args.requestId,
        agentVault: args.agentVault,
        redeemer: args.redeemer,
        redemptionAmountUBA: args.redemptionAmountUBA,
        redeemedVaultCollateralWei: args.redeemedVaultCollateralWei,
        redeemedPoolCollateralWei: args.redeemedPoolCollateralWei,
      };
    } catch {
      // Ignore unrelated or malformed logs and continue looking for the matching event.
    }
  }
  return null;
}

export class ExecutionService {
  constructor(private readonly options: ExecutionServiceOptions) {}

  prepare(context: ExecutionContext): PreparedExecution {
    assertDefaultExecutionInvariants(context);
    const transaction = buildRedemptionPaymentDefaultTransaction(
      context.proof,
      context.requestId,
      context.assetManager,
    );
    assertTransactionTarget(transaction, context.assetManager);

    return {
      status: "PREPARED",
      network: { name: "Coston2", chainId: COSTON2_CHAIN_ID },
      transaction,
    };
  }

  async execute(
    context: ExecutionContext,
    transaction: RedemptionPaymentDefaultTransaction,
    callerAddress: Address,
  ): Promise<SubmittedExecution> {
    if (this.options.mode !== "testnet_operator_key") {
      throw new Error("Transaction submission is disabled in manual execution mode");
    }
    if (!this.options.wallet || !this.options.operatorAddress) {
      throw new Error("Testnet operator execution requires a wallet and operator address");
    }
    if (callerAddress.toLowerCase() !== this.options.operatorAddress.toLowerCase()) {
      throw new Error("Caller is not the configured Coston2 operator");
    }
    if (this.options.wallet.address.toLowerCase() !== this.options.operatorAddress.toLowerCase()) {
      throw new Error("Configured operator address does not match the signing wallet");
    }

    assertDefaultExecutionInvariants(context);
    assertTransactionTarget(transaction, context.assetManager);

    const chainId = await this.options.chain.getChainId();
    if (chainId !== COSTON2_CHAIN_ID) {
      throw new Error(`Unsupported execution chain ${chainId}; expected Coston2 chain ID ${COSTON2_CHAIN_ID}`);
    }

    const txHash = await this.options.wallet.sendTransaction({
      to: transaction.to,
      data: transaction.data,
      value: transaction.value,
      chainId: COSTON2_CHAIN_ID,
    });
    const receipt = await this.options.chain.waitForTransactionReceipt({ hash: txHash });

    if (receipt.status === "reverted") {
      return {
        status: "FAILED",
        txHash,
        blockNumber: receipt.blockNumber,
        failureCode: "TRANSACTION_REVERTED",
      };
    }

    const protocolEvent = readRedemptionDefaultEvent(receipt.logs, context.assetManager, context.requestId);
    if (!protocolEvent) {
      return {
        status: "FAILED",
        txHash,
        blockNumber: receipt.blockNumber,
        failureCode: "PROTOCOL_EVENT_MISSING",
      };
    }

    return {
      status: "CONFIRMED",
      txHash,
      blockNumber: receipt.blockNumber,
      protocolEvent,
    };
  }
}

interface Coston2OperatorClientOptions {
  rpcUrl: string;
  privateKey: Hex;
  operatorAddress: Address;
}

interface Coston2OperatorClients {
  chain: ExecutionChain;
  wallet: ExecutionWallet;
}

export function createCoston2OperatorClients(
  options: Coston2OperatorClientOptions,
): Coston2OperatorClients {
  const account = privateKeyToAccount(options.privateKey);
  if (account.address.toLowerCase() !== options.operatorAddress.toLowerCase()) {
    throw new Error("Operator private key does not match OPERATOR_ADDRESS");
  }

  const publicClient = createPublicClient({
    chain: coston2,
    transport: http(options.rpcUrl),
  });
  const walletClient = createWalletClient({
    account,
    chain: coston2,
    transport: http(options.rpcUrl),
  });

  return {
    chain: {
      getChainId: () => publicClient.getChainId(),
      waitForTransactionReceipt: async (input) => {
        const receipt = await publicClient.waitForTransactionReceipt(input);
        return {
          status: receipt.status,
          blockNumber: receipt.blockNumber,
          logs: receipt.logs.map((log) => ({
            address: log.address,
            data: log.data,
            topics: [...log.topics] as Hex[],
          })),
        };
      },
    },
    wallet: {
      address: account.address,
      sendTransaction: (input) => walletClient.sendTransaction({ ...input, account }),
    },
  };
}
