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
server.on("error", (error) => {
  // R18: bind ocupado/permissão vira erro tratado, sem stack crua.
  console.error(`Erro ao escutar em ${config.host}:${config.port}: ${error.code ?? error.message}`);
  process.exit(1);
});
// Timeouts explícitos (slowloris/conexões penduradas), sem cortar uma
// geração legítima: requestTimeout fica acima do timeout do provedor.
server.headersTimeout = 15_000;
server.keepAliveTimeout = 5_000;
server.requestTimeout = Math.max(120_000, config.llmTimeoutMs + 30_000);

let shuttingDown = false;
for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    if (shuttingDown) return;
    shuttingDown = true;
    server.close(() => process.exit(0));
    // Fecha keep-alive ocioso na hora; requisição em andamento tem até 10s.
    server.closeIdleConnections?.();
    setTimeout(() => {
      console.error("Encerramento forçado após 10s aguardando conexões.");
      server.closeAllConnections?.();
      process.exit(0);
    }, 10_000).unref();
  });
}
