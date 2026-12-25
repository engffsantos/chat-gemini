#!/usr/bin/env node
// Harness compartilhado dos checks locais (Frente B): sobe o servidor REAL
// (server.js) em loopback com provedor fake — sem rede de IA, sem custo,
// sem segredos. Nunca aponta para host externo.
import { spawn } from "node:child_process";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

export async function startServer(extraEnv = {}) {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const env = {
    ...process.env,
    LLM_PROVIDER: "fake",
    HOST: "127.0.0.1",
    PORT: String(port),
    // Limpa qualquer credencial herdada: fake é o único provedor aqui.
    GEMINI_API_KEY: "",
    OPENAI_API_KEY: "",
    ANTHROPIC_API_KEY: "",
    APP_ACCESS_TOKEN: "",
    APP_ADMIN_TOKEN: "",
    ENABLE_REAL_PROVIDERS: "",
    ENABLE_OLLAMA: "",
    ...extraEnv,
  };
  const child = spawn(process.execPath, ["server.js"], {
    cwd: ROOT,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (d) => (output += d));
  child.stderr.on("data", (d) => (output += d));
  const deadline = Date.now() + 10_000;
  for (;;) {
    if (child.exitCode !== null)
      throw new Error(`servidor saiu antes de ficar pronto (exit ${child.exitCode}): ${output}`);
    try {
      const res = await fetch(`${base}/health`);
      if (res.ok) break;
    } catch {
      /* ainda subindo */
    }
    if (Date.now() > deadline) throw new Error(`timeout aguardando /health: ${output}`);
    await new Promise((r) => setTimeout(r, 50));
  }
  return { child, port, base, output: () => output };
}

export function stopServer(child, signal = "SIGTERM") {
  return new Promise((resolve) => {
    if (child.exitCode !== null) return resolve({ code: child.exitCode, ms: 0 });
    const started = Date.now();
    const timer = setTimeout(() => child.kill("SIGKILL"), 15_000);
    child.once("exit", (code, sig) => {
      clearTimeout(timer);
      resolve({ code, signal: sig, ms: Date.now() - started });
    });
    child.kill(signal);
  });
}

// Requisição crua: permite Host/Origin/métodos que o fetch normaliza ou bloqueia.
export function rawRequest(port, { method = "GET", path: reqPath = "/", headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, method, path: reqPath, headers }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () =>
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks).toString("utf-8"),
        }),
      );
    });
    req.on("error", reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

export async function newSession(base) {
  const res = await fetch(`${base}/api/session`);
  const data = await res.json();
  const cookie = (res.headers.get("set-cookie") ?? "").split(";")[0];
  return { cookie, csrfToken: data.csrfToken, status: res.status, data, headers: res.headers };
}

export async function chat(base, session, message, extra = {}) {
  const started = Date.now();
  const res = await fetch(`${base}/api/chat`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie: session.cookie,
      "x-csrf-token": session.csrfToken,
    },
    body: JSON.stringify({ message, ...extra }),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, ms: Date.now() - started };
}

export function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

export class Checks {
  constructor(title) {
    this.title = title;
    this.results = [];
  }
  check(name, pass, detail = "") {
    this.results.push({ name, pass: Boolean(pass), detail });
    console.log(`${pass ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
  }
  summary() {
    const failed = this.results.filter((r) => !r.pass);
    console.log(
      `\n${this.title}: ${this.results.length - failed.length}/${this.results.length} PASS` +
        (failed.length ? `; falhas: ${failed.map((f) => f.name).join(", ")}` : ""),
    );
    return failed.length === 0;
  }
}
