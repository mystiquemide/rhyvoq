import { describe, expect, it } from "vitest";
import { assertCoston2ChainId, verifyCoston2Rpc } from "../src/network.js";

describe("Coston2 network verification", () => {
  it("accepts chain ID 114", () => {
    expect(() => assertCoston2ChainId(114)).not.toThrow();
  });

  it("rejects unsupported chain IDs", () => {
    expect(() => assertCoston2ChainId(1)).toThrow("expected Coston2 chain ID 114");
  });

  it("verifies through an injected chain reader", async () => {
    await expect(
      verifyCoston2Rpc("https://example.com/rpc", async () => 114),
    ).resolves.toEqual({ network: "Coston2", chainId: 114 });
  });

  it("rejects an injected unsupported chain", async () => {
    await expect(
      verifyCoston2Rpc("https://example.com/rpc", async () => 1),
    ).rejects.toThrow("expected Coston2 chain ID 114");
  });
});
