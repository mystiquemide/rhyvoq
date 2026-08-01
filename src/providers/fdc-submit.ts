import type { Address, Hex, PublicClient } from "viem";
import {
  createPublicClient,
  createWalletClient,
  http,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { coston2, COSTON2_CHAIN_ID } from "../network.js";

const CONTRACT_REGISTRY_ADDRESS = "0xaD67FE66660Fb8dFE9d6b1b4240d8650e30F6019" as Address;

const CONTRACT_REGISTRY_ABI = [
  {
    type: "function",
    name: "getContractAddressByName",
    stateMutability: "view",
    inputs: [{ name: "_name", type: "string" }],
    outputs: [{ name: "", type: "address" }],
  },
] as const;

const FDC_HUB_ABI = [
  {
    type: "function",
    name: "requestAttestation",
    stateMutability: "payable",
    inputs: [{ name: "_data", type: "bytes" }],
    outputs: [],
  },
] as const;

const FDC_REQUEST_FEE_ABI = [
  {
    type: "function",
    name: "getRequestFee",
    stateMutability: "view",
    inputs: [{ name: "_data", type: "bytes" }],
    outputs: [{ name: "", type: "uint256" }],
  },
] as const;

const RELAY_ABI = [
  {
    type: "function",
    name: "getVotingRoundId",
    stateMutability: "view",
    inputs: [{ name: "_timestamp", type: "uint256" }],
    outputs: [{ name: "_votingRoundId", type: "uint256" }],
  },
] as const;

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

export interface FdcSubmissionResult {
  status: "SUBMITTED";
  txHash: Hex;
  blockNumber: bigint;
  blockTimestamp: bigint;
  votingRoundId: bigint;
  requestFee: bigint;
  fdcHubAddress: Address;
  feeConfigurationAddress: Address;
  relayAddress: Address;
}

export interface FdcSubmissionProvider {
  submit(requestBytes: Hex): Promise<FdcSubmissionResult>;
}

interface ResolvedFdcContracts {
  fdcHubAddress: Address;
  feeConfigurationAddress: Address;
  relayAddress: Address;
}

function contractAddress(value: string, name: string): Address {
  if (value.toLowerCase() === ZERO_ADDRESS) {
    throw new Error(`Coston2 Contract Registry returned no address for ${name}`);
  }
  return value as Address;
}

async function resolveFdcContracts(publicClient: PublicClient): Promise<ResolvedFdcContracts> {
  const [fdcHub, feeConfiguration, relay] = await Promise.all([
    publicClient.readContract({
      address: CONTRACT_REGISTRY_ADDRESS,
      abi: CONTRACT_REGISTRY_ABI,
      functionName: "getContractAddressByName",
      args: ["FdcHub"],
    }),
    publicClient.readContract({
      address: CONTRACT_REGISTRY_ADDRESS,
      abi: CONTRACT_REGISTRY_ABI,
      functionName: "getContractAddressByName",
      args: ["FdcRequestFeeConfigurations"],
    }),
    publicClient.readContract({
      address: CONTRACT_REGISTRY_ADDRESS,
      abi: CONTRACT_REGISTRY_ABI,
      functionName: "getContractAddressByName",
      args: ["Relay"],
    }),
  ]);

  return {
    fdcHubAddress: contractAddress(fdcHub, "FdcHub"),
    feeConfigurationAddress: contractAddress(feeConfiguration, "FdcRequestFeeConfigurations"),
    relayAddress: contractAddress(relay, "Relay"),
  };
}

export interface Coston2FdcSubmissionOptions {
  rpcUrl: string;
  privateKey: Hex;
  operatorAddress: Address;
}

export function createCoston2FdcSubmissionProvider(
  options: Coston2FdcSubmissionOptions,
): FdcSubmissionProvider {
  const account = privateKeyToAccount(options.privateKey);
  if (account.address.toLowerCase() !== options.operatorAddress.toLowerCase()) {
    throw new Error("FDC operator address does not match the signing wallet");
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
    async submit(requestBytes: Hex): Promise<FdcSubmissionResult> {
      const chainId = await publicClient.getChainId();
      if (chainId !== COSTON2_CHAIN_ID) {
        throw new Error(`Unsupported FDC submission chain ${chainId}; expected Coston2 chain ID ${COSTON2_CHAIN_ID}`);
      }

      const contracts = await resolveFdcContracts(publicClient);
      const requestFee = await publicClient.readContract({
        address: contracts.feeConfigurationAddress,
        abi: FDC_REQUEST_FEE_ABI,
        functionName: "getRequestFee",
        args: [requestBytes],
      });
      const txHash = await walletClient.writeContract({
        account,
        chain: coston2,
        address: contracts.fdcHubAddress,
        abi: FDC_HUB_ABI,
        functionName: "requestAttestation",
        args: [requestBytes],
        value: requestFee,
      });
      const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
      if (receipt.status === "reverted") {
        throw new Error(`FDC attestation transaction reverted: ${txHash}`);
      }

      const block = await publicClient.getBlock({ blockNumber: receipt.blockNumber });
      const votingRoundId = await publicClient.readContract({
        address: contracts.relayAddress,
        abi: RELAY_ABI,
        functionName: "getVotingRoundId",
        args: [block.timestamp],
      });

      return {
        status: "SUBMITTED",
        txHash,
        blockNumber: receipt.blockNumber,
        blockTimestamp: block.timestamp,
        votingRoundId,
        requestFee,
        ...contracts,
      };
    },
  };
}
