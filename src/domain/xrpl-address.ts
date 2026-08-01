import { keccak256, stringToBytes, type Hex } from "viem";

export function hashXrplAddress(address: string): Hex {
  if (address.length === 0) {
    throw new Error("XRPL address must be non-empty");
  }
  return keccak256(stringToBytes(address));
}
