#!/usr/bin/env node
// Simulação de runtime equivalente ao container (sem docker/podman neste
// ambiente): /health, /ready e SIGTERM gracioso medido com conexão
// keep-alive ociosa aberta — o caso que trava server.close() sem
// closeIdleConnections. Build real de imagem NÃO é executado aqui.
// Uso: node scripts/security/runtime-check.mjs
import http from "node:http";
import { Checks, startServer } from "./harness.mjs";

const checks = new Checks("Runtime/SIGTERM");
const srv = await startServer();
const agent = new http.Agent({ keepAlive: true });
const get = (path) =>
  new Promise((resolve, reject) => {
    http
      .get({ host: "127.0.0.1", port: srv.port, path, agent }, (res) => {
        res.resume();
        res.on("end", () => resolve(res.statusCode));
      })
      .on("error", reject);
  });

checks.check("GET /health 200", (await get("/health")) === 200);
checks.check("GET /ready 200", (await get("/ready")) === 200);
// Conexão keep-alive fica ociosa no agent; SIGTERM deve encerrar rápido.
const started = Date.now();
const exited = new Promise((resolve) =>
  srv.child.once("exit", (code, signal) => resolve({ code, signal })),
);
srv.child.kill("SIGTERM");
const { code, signal } = await Promise.race([
  exited,
  new Promise((resolve) => setTimeout(() => resolve({ code: null, signal: "timeout" }), 15_000)),
]);
const ms = Date.now() - started;
console.log(`SIGTERM com keep-alive ocioso: exit=${code} signal=${signal} em ${ms}ms`);
checks.check("SIGTERM gracioso rápido (<2s, exit 0)", code === 0 && ms < 2000, `${ms}ms`);
agent.destroy();
if (code === null) srv.child.kill("SIGKILL");
process.exit(checks.summary() ? 0 : 1);
