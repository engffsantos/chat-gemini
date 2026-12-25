#!/usr/bin/env node
// Carga/concorrência/isolamento/resiliência (Frente B), gratuito e local:
// HTTP contra servidor real com fake + gateway em processo com stub (timeout/
// orçamento/concorrência não são exercitáveis pelo fake instantâneo, que é
// isento de orçamento por desenho). Nenhuma chamada real de IA.
// Uso: node scripts/security/load-local.mjs
import { Checks, chat, newSession, percentile, startServer, stopServer } from "./harness.mjs";
import { LlmGateway } from "../../src/services/gateway.js";

const checks = new Checks("Carga local");
const SESSIONS = 20;
const PER_SESSION = 5; // 100 chats < teto IP de 120/min do /api/chat

let srv = await startServer({ RATE_LIMIT_PER_MINUTE: "1000", MAX_SESSIONS: "200" });
try {
  const sessions = [];
  for (let i = 0; i < SESSIONS; i++) sessions.push(await newSession(srv.base));
  checks.check(
    `${SESSIONS} sessões criadas`,
    sessions.every((s) => s.status === 200 && s.cookie),
    `statuses=${[...new Set(sessions.map((s) => s.status))].join(",")}`,
  );

  const started = Date.now();
  const jobs = [];
  sessions.forEach((session, i) => {
    for (let j = 0; j < PER_SESSION; j++)
      jobs.push(chat(srv.base, session, `preço do Item A marcador-sessao-${i}`));
  });
  const results = await Promise.all(jobs);
  const wallMs = Date.now() - started;
  const latencies = results.map((r) => r.ms);
  const ok = results.filter((r) => r.status === 200).length;
  console.log(
    `carga HTTP: ${results.length} chats, ${ok} ok, parede=${wallMs}ms, ` +
      `p50=${percentile(latencies, 50)}ms p95=${percentile(latencies, 95)}ms ` +
      `max=${Math.max(...latencies)}ms, vazão=${(results.length / (wallMs / 1000)).toFixed(1)} req/s`,
  );
  checks.check("carga concorrente sem erros", ok === results.length, `${ok}/${results.length} 200`);

  // Isolamento sob carga: cada sessão só lista as próprias conversas e não
  // lê a conversa de outra pelo id.
  const lists = await Promise.all(
    sessions.map(async (s) => {
      const res = await fetch(`${srv.base}/api/conversations`, { headers: { cookie: s.cookie } });
      return (await res.json()).conversations ?? [];
    }),
  );
  const isolated = lists.every((list, i) =>
    list.every(
      (c) => !c.title.includes("marcador-sessao-") || c.title.includes(`marcador-sessao-${i}`),
    ),
  );
  checks.check(
    "isolamento de listagem entre sessões",
    isolated,
    `conversas/sessão=${lists[0].length}`,
  );
  const foreignId = lists[1]?.[0]?.id;
  const foreign = await fetch(`${srv.base}/api/conversations/${foreignId}`, {
    headers: { cookie: sessions[0].cookie },
  });
  checks.check("leitura cruzada por id 404", foreign.status === 404, `status=${foreign.status}`);

  // Payload grande + recuperação após erro
  const big = await fetch(`${srv.base}/api/chat`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie: sessions[0].cookie,
      "x-csrf-token": sessions[0].csrfToken,
    },
    body: JSON.stringify({ message: "x".repeat(300_000) }),
  });
  const after = await chat(srv.base, sessions[0], "preço do Item A");
  checks.check(
    "payload grande 413 e recuperação",
    big.status === 413 && after.status === 200,
    `big=${big.status} depois=${after.status}`,
  );
} finally {
  await stopServer(srv.child);
}

// Rajada contra rate limit de sessão (instância dedicada, limite 5/min)
srv = await startServer({ RATE_LIMIT_PER_MINUTE: "5" });
try {
  const session = await newSession(srv.base);
  const burst = await Promise.all(
    Array.from({ length: 20 }, () => chat(srv.base, session, "preço do Item A")),
  );
  const ok = burst.filter((r) => r.status === 200).length;
  const limited = burst.filter((r) => r.status === 429).length;
  console.log(`rajada rate-limit: 20 concorrentes -> ${ok} ok, ${limited} x 429`);
  checks.check("rajada respeita rate limit", ok <= 5 && limited >= 15, `ok=${ok} 429=${limited}`);
} finally {
  await stopServer(srv.child);
}

// Gateway em processo com stub (sem IA real): concorrência, orçamento, timeout
const slowStub = (name, delayMs) => ({
  name,
  generate: () =>
    new Promise((resolve) =>
      setTimeout(
        () => resolve({ text: "ok", usage: { inputTokens: 10, outputTokens: 10 } }),
        delayMs,
      ),
    ),
});
const req = {
  systemInstruction: "s",
  messages: [{ role: "user", text: "oi" }],
  maxOutputTokens: 10,
};

{
  const gw = new LlmGateway(slowStub("fake", 100), { maxConcurrent: 2, timeoutMs: 5000 });
  const settled = await Promise.allSettled(Array.from({ length: 10 }, () => gw.generate(req)));
  const ok = settled.filter((s) => s.status === "fulfilled").length;
  const conc = settled.filter((s) => s.reason?.code === "CONCURRENCY").length;
  console.log(`gateway concorrência: 10 pedidos, teto 2 -> ${ok} ok, ${conc} CONCURRENCY`);
  checks.check("teto de concorrência do gateway", ok === 2 && conc === 8, `ok=${ok} conc=${conc}`);
}
{
  // Orçamento só vale p/ provedor real; stub nomeado como real, sem rede.
  const gw = new LlmGateway(slowStub("gemini", 0), { maxTokensPerDay: 1, timeoutMs: 5000 });
  const err = await gw.generate(req).catch((e) => e);
  checks.check("orçamento fail-closed (stub real)", err.code === "BUDGET", `code=${err.code}`);
}
{
  const gw = new LlmGateway(slowStub("fake", 300), { timeoutMs: 50, circuitThreshold: 5 });
  const started = Date.now();
  const err = await gw.generate(req).catch((e) => e);
  const elapsed = Date.now() - started;
  gw.provider = slowStub("fake", 0);
  const recovered = await gw.generate(req).catch((e) => e);
  console.log(
    `gateway timeout: ${elapsed}ms code=${err.code}; recuperação=${recovered.text ?? recovered.code}`,
  );
  checks.check(
    "timeout do gateway + recuperação",
    err.code === "TIMEOUT" && elapsed < 250 && recovered.text === "ok",
    `elapsed=${elapsed}ms`,
  );
}

process.exit(checks.summary() ? 0 : 1);
