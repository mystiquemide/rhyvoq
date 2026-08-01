try {
  const { buildApp } = await import("./app.js");
  const { buildDependencies } = await import("./bootstrap.js");
  const { loadConfig } = await import("./config.js");
  const { verifyCoston2Rpc } = await import("./network.js");
  const config = loadConfig();

  if (config.COSTON2_RPC_URL) {
    const network = await verifyCoston2Rpc(config.COSTON2_RPC_URL);
    console.log(`Verified ${network.network} chain ID ${network.chainId}`);
  }

  const dependencies = buildDependencies(config);
  const app = buildApp(config, dependencies);
  await app.listen({ host: config.HOST, port: config.PORT });
} catch (error) {
  console.error(error instanceof Error ? error.message : "Unable to start server");
  process.exit(1);
}
