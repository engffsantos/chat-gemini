import test from "node:test";
import assert from "node:assert/strict";
import { LlmGateway } from "../src/services/gateway.js";
import { checkInput } from "../src/services/policy.js";
import { estimateTokens } from "../src/services/prompt.js";
import { validateProviderBaseUrl } from "../src/providers/http-providers.js";
import { RetrievalIndex } from "../src/services/retrieval.js";
import { loadConfig } from "../src/config.js";
import { createApp } from "../src/app.js";

const req = { systemInstruction: "sys", messages: [{ role: "user", text: "oi" }] };

test("R6 reserva é liberada em falha sem usage; sucesso mantém reserva", async () => {
  const failing = {
    name: "gemini",
    generate: async () => {
      throw Object.assign(new Error("quota"), { code: "QUOTA" });
    },
  };
  const gw = new LlmGateway(failing, { maxTokensPerDay: 100_000 });
  await assert.rejects(gw.generate(req), (e) => e.code === "QUOTA");
  assert.equal(gw.ledger.reservedTokens, 0, "falha não queima o orçamento do dia");
  const ok = {
    name: "gemini",
    generate: async () => ({ text: "ok", usage: { inputTokens: 5, outputTokens: 5 } }),
  };
  const gw2 = new LlmGateway(ok, { maxTokensPerDay: 100_000 });
  await gw2.generate(req);
  assert.ok(gw2.ledger.reservedTokens > 0);
  assert.equal(gw2.ledger.actualTokens, 10);
});

test("R6 Ollama remoto consome orçamento; loopback é isento", async () => {
  const remote = {
    name: "ollama",
    baseUrl: "https://ollama.example.com",
    generate: async () => ({ text: "ok", usage: {} }),
  };
  await assert.rejects(
    new LlmGateway(remote, { maxTokensPerDay: 0 }).generate(req),
    (e) => e.code === "BUDGET",
  );
  const local = { ...remote, baseUrl: "http://127.0.0.1:11434" };
  const result = await new LlmGateway(local, { maxTokensPerDay: 0 }).generate(req);
  assert.equal(result.text, "ok");
});

test("R6 estimativa conservadora chars/3", () => {
  assert.equal(estimateTokens("x".repeat(300)), 100);
});

test("R7 segredo em query/Basic bloqueia; PII é sinalizada separada", () => {
  assert.equal(checkInput("veja https://x.example/?key=abcdefgh12345678").blocked, true);
  assert.equal(checkInput("Authorization: Basic dXNlcjpwYXNzd29yZA==").blocked, true);
  const pii = checkInput("meu cpf 123.456.789-09 e email ana@exemplo.com");
  assert.equal(pii.blocked, false);
  assert.ok(pii.piiFindings.some((f) => f.type === "cpf"));
  assert.ok(!JSON.stringify(pii.piiFindings).includes("123.456"));
});

test("R7 API fake avisa PII sem bloquear; provedor externo bloqueia", async (t) => {
  const config = loadConfig({ LLM_PROVIDER: "fake" });
  const app = createApp(config);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const sres = await fetch(`${base}/api/session`);
  const { csrfToken } = await sres.json();
  const cookie = sres.headers.get("set-cookie").split(";")[0];
  const res = await fetch(`${base}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie, "x-csrf-token": csrfToken },
    body: JSON.stringify({ message: "preço do Item A? contato ana@exemplo.com" }),
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(data.policyWarning);
  assert.ok(data.policyFindings.some((f) => f.type === "email"));
});

test("R9 SSRF: domínio fc.* legítimo passa; IPv6 privado/mapped bloqueia", () => {
  assert.ok(
    validateProviderBaseUrl("openai", "https://fc.example.com", { allowCustomBaseUrl: true }),
  );
  assert.ok(
    validateProviderBaseUrl("openai", "https://fd.example.com", { allowCustomBaseUrl: true }),
  );
  for (const url of [
    "https://[::ffff:127.0.0.1]",
    "https://[fd00::1]",
    "https://[fe80::1]",
    "https://[::]",
  ])
    assert.throws(
      () => validateProviderBaseUrl("openai", url, { allowCustomBaseUrl: true }),
      (e) => e.code === "PROVIDER_URL_DENIED",
      url,
    );
});

test("R10 integral tem teto de chunks/chars", () => {
  const index = new RetrievalIndex();
  const docs = Array.from({ length: 30 }, (_, i) => ({
    id: `d${i}`,
    name: `d${i}`,
    version: 1,
    sha256: `h${i}`,
    source: "t",
    text: "palavra ".repeat(400),
  }));
  index.reindex(docs);
  const ranked = index.search("palavra", { k: 5, strategy: "integral" });
  assert.ok(ranked.length <= 100);
  assert.ok(ranked.reduce((a, r) => a + r.chunk.text.length, 0) <= 60_000);
});

test("PII bloqueia cada tentativa externa, inclusive fallback e agente que exclui fake", async () => {
  let externalCalls = 0;
  const external = {
    name: "gemini",
    generate: async () => {
      externalCalls++;
      return { text: "ok", usage: {} };
    },
  };
  const fakeFail = {
    name: "fake",
    generate: async () => {
      throw Object.assign(new Error("falha sintética"), { code: "UPSTREAM" });
    },
  };
  const gw = new LlmGateway(fakeFail, {
    maxTokensPerDay: 100_000,
    fallbackProviders: [external],
    allowFallback: true,
  });
  const piiReq = {
    systemInstruction: "sys",
    messages: [{ role: "user", text: "contato teste@exemplo.com" }],
  };
  for (const allowedProviders of [undefined, ["gemini"]]) {
    await assert.rejects(
      gw.generate({ ...piiReq, allowedProviders }),
      (e) => e.code === "PII_BLOCKED",
    );
  }
  assert.equal(externalCalls, 0);
  const normal = await gw.generate(req);
  assert.equal(normal.provider, "gemini");
  assert.equal(externalCalls, 1);
  const remoteOllama = { ...external, name: "ollama", baseUrl: "https://ollama.example.com" };
  await assert.rejects(
    new LlmGateway(remoteOllama, { maxTokensPerDay: 100_000 }).generate(piiReq),
    (e) => e.code === "PII_BLOCKED",
  );
  assert.equal(externalCalls, 1);
});

test("PII em histórico, contexto ou variáveis bloqueia a tentativa externa real", async () => {
  let calls = 0;
  const gw = new LlmGateway(
    {
      name: "anthropic",
      generate: async () => {
        calls++;
        return { text: "ok", usage: {} };
      },
    },
    { maxTokensPerDay: 100_000 },
  );
  for (const request of [
    { ...req, systemInstruction: "contato administrativo admin@exemplo.com" },
    {
      ...req,
      messages: [{ role: "user", text: "histórico: contato teste@exemplo.com" }, ...req.messages],
    },
  ])
    await assert.rejects(gw.generate(request), (e) => e.code === "PII_BLOCKED");
  assert.equal(calls, 0);
});

test("API JSON/SSE propaga bloqueio de PII sem expor valores ao fallback", async (t) => {
  let calls = 0;
  const primary = {
    name: "fake",
    generate: async () => {
      throw Object.assign(new Error("falha sintética"), { code: "UPSTREAM" });
    },
  };
  const external = {
    name: "openai",
    generate: async () => {
      calls++;
      return { text: "ok", usage: {} };
    },
  };
  const gateway = new LlmGateway(primary, {
    maxTokensPerDay: 100_000,
    fallbackProviders: [external],
    allowFallback: true,
  });
  const app = createApp(loadConfig({ LLM_PROVIDER: "fake" }), { provider: primary, gateway });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const s = await fetch(base + "/api/session");
  const { csrfToken } = await s.json();
  const headers = {
    "content-type": "application/json",
    cookie: s.headers.get("set-cookie").split(";")[0],
    "x-csrf-token": csrfToken,
  };
  for (const route of ["/api/chat", "/api/chat/stream"]) {
    const response = await fetch(base + route, {
      method: "POST",
      headers,
      body: JSON.stringify({ message: "preço do Item A, teste@exemplo.com" }),
    });
    assert.equal(response.status, 400);
    const body = await response.text();
    assert.ok(!body.includes("teste@exemplo.com"));
    const data = JSON.parse(body);
    assert.equal(data.code, "PII_BLOCKED");
    assert.ok(data.findings.some((f) => f.type === "email"));
  }
  assert.equal(calls, 0);
});
