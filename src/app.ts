import Fastify, { type FastifyInstance } from "fastify";
import { loadConfig, providerConfiguration, type AppConfig } from "./config.js";

export function buildApp(config: AppConfig = loadConfig()): FastifyInstance {
  const app = Fastify({ logger: false });

  app.get("/health", async () => ({
    status: "ok",
    service: "rhyvoq-backend",
    version: "0.1.0",
    network: {
      name: config.NETWORK_NAME,
      chainId: config.CHAIN_ID,
    },
    executionMode: config.EXECUTION_MODE,
    providers: providerConfiguration(config),
  }));

  return app;
}
