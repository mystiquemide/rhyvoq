import type { Address, Hex, PublicClient } from "viem";
import {
  FXRP_ASSET_MANAGER_ABI,
  FXRP_ASSET_MANAGER_COSTON2,
  FXRP_REDEMPTION_REQUESTED_EVENT,
} from "./fxrp.js";

export const REDEMPTION_STATUS = [
  "ACTIVE",
  "DEFAULTED_UNCONFIRMED",
  "SUCCESSFUL",
  "DEFAULTED_FAILED",
  "BLOCKED",
  "REJECTED",
] as const;

const LOG_QUERY_CHUNK_SIZE = 30n;

export type RedemptionStatus = (typeof REDEMPTION_STATUS)[number];

export interface RedemptionRequestedEvent {
  agentVault: Address;
  redeemer: Address;
  requestId: bigint;
  paymentAddress: string;
  valueUBA: bigint;
  feeUBA: bigint;
  firstUnderlyingBlock: bigint;
  lastUnderlyingBlock: bigint;
  lastUnderlyingTimestamp: bigint;
  paymentReference: Hex;
  executor: Address;
  executorFeeNatWei: bigint;
  blockNumber: bigint;
  transactionHash: Hex;
  logIndex: number;
}

interface RedemptionRequestedEventArgs {
  agentVault?: Address;
  redeemer?: Address;
  requestId?: bigint;
  paymentAddress?: string;
  valueUBA?: bigint;
  feeUBA?: bigint;
  firstUnderlyingBlock?: bigint;
  lastUnderlyingBlock?: bigint;
  lastUnderlyingTimestamp?: bigint;
  paymentReference?: Hex;
  executor?: Address;
  executorFeeNatWei?: bigint;
}

interface RedemptionRequestedLog {
  args?: RedemptionRequestedEventArgs;
  blockNumber: bigint | null;
  transactionHash: Hex | null;
  logIndex: number | null;
}

export interface RedemptionRequestState {
  redemptionRequestId: bigint;
  status: RedemptionStatus;
  statusCode: number;
  agentVault: Address;
  redeemer: Address;
  paymentAddress: string;
  paymentReference: Hex;
  valueUBA: bigint;
  feeUBA: bigint;
  poolFeeShareBIPS: number;
  firstUnderlyingBlock: bigint;
  lastUnderlyingBlock: bigint;
  lastUnderlyingTimestamp: bigint;
  timestamp: bigint;
  poolSelfClose: boolean;
  transferToCoreVault: boolean;
  executor: Address;
  executorFeeNatWei: bigint;
}

function statusFromCode(statusCode: number): RedemptionStatus {
  const status = REDEMPTION_STATUS[statusCode];
  if (!status) {
    throw new Error(`Unknown redemption request status code ${statusCode}`);
  }
  return status;
}

export function createAssetManagerReader(
  client: PublicClient,
  assetManager: Address = FXRP_ASSET_MANAGER_COSTON2,
) {
  return {
    async getRedemptionRequestedEvents(
      fromBlock: bigint,
      toBlock: bigint,
    ): Promise<RedemptionRequestedEvent[]> {
      if (fromBlock > toBlock) {
        throw new Error("fromBlock must be less than or equal to toBlock");
      }

      const logs: RedemptionRequestedLog[] = [];
      for (let chunkFrom = fromBlock; chunkFrom <= toBlock; chunkFrom += LOG_QUERY_CHUNK_SIZE) {
        const chunkTo = chunkFrom + LOG_QUERY_CHUNK_SIZE - 1n <= toBlock
          ? chunkFrom + LOG_QUERY_CHUNK_SIZE - 1n
          : toBlock;
        const chunkLogs = await client.getLogs({
          address: assetManager,
          event: FXRP_REDEMPTION_REQUESTED_EVENT,
          fromBlock: chunkFrom,
          toBlock: chunkTo,
        }) as unknown as RedemptionRequestedLog[];
        logs.push(...chunkLogs);
      }

      return logs.map((log) => {
        const args = log.args;
        if (
          log.blockNumber === null ||
          log.transactionHash === null ||
          log.logIndex === null ||
          !args?.agentVault ||
          !args.redeemer ||
          args.requestId === undefined ||
          args.paymentAddress === undefined ||
          args.valueUBA === undefined ||
          args.feeUBA === undefined ||
          args.firstUnderlyingBlock === undefined ||
          args.lastUnderlyingBlock === undefined ||
          args.lastUnderlyingTimestamp === undefined ||
          args.paymentReference === undefined ||
          !args.executor ||
          args.executorFeeNatWei === undefined
        ) {
          throw new Error("Incomplete RedemptionRequested event log");
        }

        return {
          agentVault: args.agentVault,
          redeemer: args.redeemer,
          requestId: args.requestId,
          paymentAddress: args.paymentAddress,
          valueUBA: args.valueUBA,
          feeUBA: args.feeUBA,
          firstUnderlyingBlock: args.firstUnderlyingBlock,
          lastUnderlyingBlock: args.lastUnderlyingBlock,
          lastUnderlyingTimestamp: args.lastUnderlyingTimestamp,
          paymentReference: args.paymentReference,
          executor: args.executor,
          executorFeeNatWei: args.executorFeeNatWei,
          blockNumber: log.blockNumber,
          transactionHash: log.transactionHash,
          logIndex: log.logIndex,
        };
      });
    },

    async getRedemptionRequestState(requestId: bigint): Promise<RedemptionRequestState> {
      const result = await client.readContract({
        address: assetManager,
        abi: FXRP_ASSET_MANAGER_ABI,
        functionName: "redemptionRequestInfo",
        args: [requestId],
      });

      const statusCode = Number(result.status);
      return {
        redemptionRequestId: result.redemptionRequestId,
        status: statusFromCode(statusCode),
        statusCode,
        agentVault: result.agentVault,
        redeemer: result.redeemer,
        paymentAddress: result.paymentAddress,
        paymentReference: result.paymentReference,
        valueUBA: result.valueUBA,
        feeUBA: result.feeUBA,
        poolFeeShareBIPS: result.poolFeeShareBIPS,
        firstUnderlyingBlock: result.firstUnderlyingBlock,
        lastUnderlyingBlock: result.lastUnderlyingBlock,
        lastUnderlyingTimestamp: result.lastUnderlyingTimestamp,
        timestamp: result.timestamp,
        poolSelfClose: result.poolSelfClose,
        transferToCoreVault: result.transferToCoreVault,
        executor: result.executor,
        executorFeeNatWei: result.executorFeeNatWei,
      };
    },
  };
}
