import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import type { AppConfig } from "../src/config.js";

const testConfig: AppConfig = {
  PORT: 3000,
  HOST: "127.0.0.1",
  NETWORK_NAME: "Coston2",
  CHAIN_ID: 114,
  EXECUTION_MODE: "manual",
};

describe("GET /health", () => {
  it("returns service and network health without provider secrets", async () => {
    const app = buildApp(testConfig);
    const response = await app.inject({ method: "GET", url: "/health" });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      status: "ok",
      service: "rhyvoq-backend",
      version: "0.1.0",
      network: {
        name: "Coston2",
        chainId: 114,
      },
      executionMode: "manual",
      providers: {
        flareRpcConfigured: false,
        xrplRpcConfigured: false,
        fdcConfigured: false,
      },
    });

    await app.close();
  });
});
