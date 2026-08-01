try {
  const { buildApp } = await import("./app.js");
  const { loadConfig } = await import("./config.js");
  const config = loadConfig();
  const app = buildApp(config);
  await app.listen({ host: config.HOST, port: config.PORT });
} catch (error) {
  console.error(error instanceof Error ? error.message : "Unable to start server");
  process.exit(1);
}
