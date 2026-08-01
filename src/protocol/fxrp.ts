import { getAddress, parseAbi, parseAbiItem } from "viem";

export const FXRP_ASSET_MANAGER_COSTON2 = getAddress(
  "0xc1Ca88b937d0b528842F95d5731ffB586f4fbDFA",
);

export const FXRP_TOKEN_COSTON2 = getAddress(
  "0x0b6A3645c240605887a5532109323A3E12273dc7",
);

export const FXRP_ASSET_MANAGER_ABI = parseAbi([
  "function fAsset() view returns (address)",
  "function assetManagerController() view returns (address)",
  "function controllerAttached() view returns (bool)",
  "function emergencyPaused() view returns (bool)",
  "function redemptionRequestInfo(uint256) view returns ((uint64 redemptionRequestId,uint8 status,address agentVault,address redeemer,string paymentAddress,bytes32 paymentReference,uint128 valueUBA,uint128 feeUBA,uint16 poolFeeShareBIPS,uint64 firstUnderlyingBlock,uint64 lastUnderlyingBlock,uint64 lastUnderlyingTimestamp,uint64 timestamp,bool poolSelfClose,bool transferToCoreVault,address executor,uint256 executorFeeNatWei))",
  "function redemptionPaymentDefault((bytes32[],(bytes32,bytes32,uint64,uint64,(uint64,uint64,uint64,bytes32,uint256,bytes32,bool,bytes32),(uint64,uint64,uint64))),uint256)",
  "event RedemptionRequested(address indexed agentVault,address indexed redeemer,uint256 indexed requestId,string paymentAddress,uint256 valueUBA,uint256 feeUBA,uint256 firstUnderlyingBlock,uint256 lastUnderlyingBlock,uint256 lastUnderlyingTimestamp,bytes32 paymentReference,address executor,uint256 executorFeeNatWei)",
  "event RedemptionDefault(address indexed agentVault,address indexed redeemer,uint256 indexed requestId,uint256 redemptionAmountUBA,uint256 redeemedVaultCollateralWei,uint256 redeemedPoolCollateralWei)",
] as const);

export const FXRP_REDEMPTION_REQUESTED_EVENT = parseAbiItem(
  "event RedemptionRequested(address indexed agentVault,address indexed redeemer,uint256 indexed requestId,string paymentAddress,uint256 valueUBA,uint256 feeUBA,uint256 firstUnderlyingBlock,uint256 lastUnderlyingBlock,uint256 lastUnderlyingTimestamp,bytes32 paymentReference,address executor,uint256 executorFeeNatWei)",
);

export const FXRP_PROTOCOL_FUNCTIONS = {
  redemptionPaymentDefault: "redemptionPaymentDefault",
} as const;

export const FXRP_CONTRACT_SOURCES = {
  addressGuide:
    "https://dev.flare.network/fassets/developer-guides/fassets-asset-manager-address-contracts-registry",
  deployedContracts: "https://dev.flare.network/fassets/reference",
  assetManagerInterface: "https://dev.flare.network/fassets/reference/IAssetManager",
  assetManagerEvents: "https://dev.flare.network/fassets/reference/IAssetManagerEvents",
} as const;
