export const CHAIN_ID = 114;
export const NETWORK_NAME = "Coston2";
export const FXRP_ASSET_MANAGER = "0xc1Ca88b937d0b528842F95d5731ffB586f4fbDFA";
export const EXPLORER_BASE = "https://coston2-explorer.flare.network";

export function explorerAddress(address: string): string {
  return `${EXPLORER_BASE}/address/${address}`;
}

export function explorerTx(hash: string): string {
  return `${EXPLORER_BASE}/tx/${hash}`;
}
