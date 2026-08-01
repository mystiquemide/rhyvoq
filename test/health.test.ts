import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { loadConfig, type AppConfig } from "../src/config.js";

const testConfig: AppConfig = {
  PORT: 3000,
  HOST: "127.0.0.1",
  NETWORK_NAME: "Coston2",
  CHAIN_ID: 114,
  EXECUTION_MODE: "manual",
  DATABASE_PATH: ":memory:",
  LOG_OPERATIONS: false,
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

describe("environment validation", () => {
  it("rejects operator-key execution without operator credentials", () => {
    expect(() => loadConfig({
      EXECUTION_MODE: "testnet_operator_key",
    })).toThrow("OPERATOR_ADDRESS, OPERATOR_PRIVATE_KEY");
  });

  it("does not expose secret values in validation errors", () => {
    const secret = "not-a-private-key-secret";
    let caught: unknown;

    try {
      loadConfig({
        PORT: "invalid",
        OPERATOR_PRIVATE_KEY: secret,
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(Error);
    expect((caught as Error).message).not.toContain(secret);
    expect((caught as Error).message).toContain("PORT");
  });

  it("strips secrets from the runtime configuration", () => {
    const config = loadConfig({
      EXECUTION_MODE: "manual",
      FDC_API_URL: "https://fdc.example.test",
      FDC_API_KEY: "fdc-secret",
      OPERATOR_PRIVATE_KEY: `0x${"1".repeat(64)}`,
    });

    expect(config).not.toHaveProperty("FDC_API_KEY");
    expect(config).not.toHaveProperty("OPERATOR_PRIVATE_KEY");
  });
});
