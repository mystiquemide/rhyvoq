import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { buildDependencies } from "../src/bootstrap.js";
import type { AppConfig } from "../src/config.js";
import { RhyvoqDatabase } from "../src/storage/database.js";

describe("runtime composition", () => {
  it("wires configured providers and persists through server shutdown", async () => {
    const directory = mkdtempSync(join(tmpdir(), "rhyvoq-bootstrap-"));
    const config: AppConfig = {
      PORT: 3000,
      HOST: "127.0.0.1",
      NETWORK_NAME: "Coston2",
      CHAIN_ID: 114,
      EXECUTION_MODE: "manual",
      DATABASE_PATH: join(directory, "rhyvoq.sqlite"),
      LOG_OPERATIONS: false,
      COSTON2_RPC_URL: "https://coston2.example.test/rpc",
      XRPL_RPC_URL: "https://xrpl.example.test",
      FDC_API_URL: "https://fdc.example.test",
      FDC_DA_URL: "https://fdc-da.example.test",
    };

    const dependencies = buildDependencies(config, { FDC_API_KEY: "fdc-test-key" });
    expect(dependencies.paymentProvider).toBeDefined();
    expect(dependencies.fdcRequestProvider).toBeDefined();
    expect(dependencies.proofPoller).toBeDefined();
    expect(dependencies.assetManagerReader).toBeDefined();
    expect(dependencies.redemptionIngestor).toBeDefined();
    expect(dependencies.executionService).toBeDefined();

    const app = buildApp(config, dependencies);
    expect((await app.inject({ method: "GET", url: "/health" })).statusCode).toBe(200);
    await app.close();

    const reopened = new RhyvoqDatabase(config.DATABASE_PATH);
    expect(reopened.listIncidents()).toEqual([]);
    reopened.close();
    rmSync(directory, { recursive: true, force: true });
  });
});
