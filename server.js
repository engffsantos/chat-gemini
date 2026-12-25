import "dotenv/config";
import { loadConfig } from "./src/config.js";
import { createApp } from "./src/app.js";

let config;
try {
  config = loadConfig();
} catch (error) {
  console.error(`Erro de configuração: ${error.message}`);
  process.exit(1);
}

const app = createApp(config);
const server = app.listen(config.port, config.host, () => {
  console.log(
    `Servidor rodando em http://${config.host}:${config.port} (provedor: ${config.provider})`,
  );
  if (config.provider === "fake")
    console.log("Modo fake: respostas simuladas, nenhuma chamada a provedor de IA.");
});

let shuttingDown = false;
for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    if (shuttingDown) return;
    shuttingDown = true;
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 10_000).unref();
  });
}
