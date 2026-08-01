import { describe, expect, it } from "vitest";
import {
  FXRP_ASSET_MANAGER_ABI,
  FXRP_ASSET_MANAGER_COSTON2,
  FXRP_TOKEN_COSTON2,
} from "../src/protocol/fxrp.js";

describe("Coston2 FXRP Asset Manager", () => {
  it("uses the official Coston2 contract addresses", () => {
    expect(FXRP_ASSET_MANAGER_COSTON2).toBe("0xc1Ca88b937d0b528842F95d5731ffB586f4fbDFA");
    expect(FXRP_TOKEN_COSTON2).toBe("0x0b6A3645c240605887a5532109323A3E12273dc7");
  });

  it("contains the official read functions and redemption events", () => {
    expect(FXRP_ASSET_MANAGER_ABI).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: "fAsset", type: "function" }),
      expect.objectContaining({ name: "assetManagerController", type: "function" }),
      expect.objectContaining({ name: "controllerAttached", type: "function" }),
      expect.objectContaining({ name: "emergencyPaused", type: "function" }),
      expect.objectContaining({ name: "RedemptionRequested", type: "event" }),
      expect.objectContaining({ name: "RedemptionDefault", type: "event" }),
    ]));

    const requested = FXRP_ASSET_MANAGER_ABI.find(
      (item) => item.type === "event" && item.name === "RedemptionRequested",
    );
    expect(requested?.inputs).toHaveLength(12);
    expect(requested?.inputs.slice(0, 3).every((input) => input.indexed)).toBe(true);

    const defaulted = FXRP_ASSET_MANAGER_ABI.find(
      (item) => item.type === "event" && item.name === "RedemptionDefault",
    );
    expect(defaulted?.inputs).toHaveLength(6);
    expect(defaulted?.inputs.slice(0, 3).every((input) => input.indexed)).toBe(true);
  });
});
