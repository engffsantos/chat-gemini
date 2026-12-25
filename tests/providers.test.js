import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import {
  OpenAiProvider,
  AnthropicProvider,
  OllamaProvider,
} from "../src/providers/http-providers.js";
import { validateModelSelection, estimateCost, catalogEntry } from "../src/providers/catalog.js";
import { LlmGateway } from "../src/services/gateway.js";
import { loadConfig } from "../src/config.js";

const req = {
  systemInstruction: "REGRA",
  messages: [
    { role: "user", text: "pergunta" },
    { role: "model", text: "resposta anterior" },
    { role: "user", text: "e agora?" },
  ],
};

async function mockServer(handler) {
  const seen = [];
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      seen.push({ url: req.url, headers: req.headers, body: JSON.parse(body || "{}") });
      handler(req, res, seen.length);
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { server, seen, baseUrl: `http://127.0.0.1:${server.address().port}` };
}
const json = (res, status, payload, headers = {}) => {
  res.writeHead(status, { "content-type": "application/json", ...headers });
  res.end(JSON.stringify(payload));
};

test("W11 desabilitado por padrão: nenhuma chamada de rede", async () => {
  let calls = 0;
  const provider = new OpenAiProvider({
    apiKey: "chave-teste",
    model: "modelo-teste",
    fetchImpl: async () => {
      calls += 1;
      throw new Error("não deveria chamar");
    },
  });
  await assert.rejects(provider.generate(req), (e) => e.code === "PROVIDER_DISABLED");
  assert.equal(calls, 0);
  assert.throws(() => loadConfig({ LLM_PROVIDER: "openai" }), /ENABLE_REAL_PROVIDERS/);
  assert.throws(() => loadConfig({ LLM_PROVIDER: "ollama" }), /ENABLE_OLLAMA/);
  assert.throws(
    () => loadConfig({ LLM_PROVIDER: "openai", ENABLE_REAL_PROVIDERS: "true" }),
    /OPENAI_API_KEY/,
  );
});

test("W11 contrato OpenAI via HTTP mock local", async (t) => {
  const { server, seen, baseUrl } = await mockServer((_req, res) =>
    json(res, 200, {
      model: "modelo-teste",
      choices: [{ message: { content: "resposta openai" }, finish_reason: "stop" }],
      usage: { prompt_tokens: 11, completion_tokens: 3 },
    }),
  );
  t.after(() => server.close());
  const provider = new OpenAiProvider({
    apiKey: "chave-teste",
    model: "modelo-teste",
    baseUrl,
    enabled: true,
    allowCustomBaseUrl: true, // mock local explícito (M8)
  });
  const result = await provider.generate(req);
  assert.equal(result.text, "resposta openai");
  assert.deepEqual(result.usage, { inputTokens: 11, outputTokens: 3, estimated: false });
  assert.equal(seen[0].url, "/v1/chat/completions");
  assert.equal(seen[0].headers.authorization, "Bearer chave-teste");
  assert.equal(seen[0].body.messages[0].role, "system");
  assert.equal(seen[0].body.messages[2].role, "assistant");
});

test("W11 contrato Anthropic via HTTP mock local", async (t) => {
  const { server, seen, baseUrl } = await mockServer((_req, res) =>
    json(res, 200, {
      model: "modelo-teste",
      content: [{ type: "text", text: "resposta anthropic" }],
      stop_reason: "end_turn",
      usage: { input_tokens: 9, output_tokens: 2 },
    }),
  );
  t.after(() => server.close());
  const provider = new AnthropicProvider({
    apiKey: "chave-teste",
    model: "modelo-teste",
    baseUrl,
    enabled: true,
    allowCustomBaseUrl: true, // mock local explícito (M8)
  });
  const result = await provider.generate(req);
  assert.equal(result.text, "resposta anthropic");
  assert.equal(seen[0].url, "/v1/messages");
  assert.equal(seen[0].headers["x-api-key"], "chave-teste");
  assert.equal(seen[0].body.system, "REGRA");
  assert.ok(seen[0].body.max_tokens > 0);
});

test("W11 contrato Ollama local e endpoint remoto negado", async (t) => {
  const { server, seen, baseUrl } = await mockServer((_req, res) =>
    json(res, 200, {
      model: "modelo-local",
      message: { content: "resposta ollama" },
      prompt_eval_count: 7,
      eval_count: 4,
    }),
  );
  t.after(() => server.close());
  const provider = new OllamaProvider({ model: "modelo-local", baseUrl, enabled: true });
  const result = await provider.generate(req);
  assert.equal(result.text, "resposta ollama");
  assert.equal(seen[0].url, "/api/chat");
  assert.equal(seen[0].body.stream, false);
  assert.throws(
    () => new OllamaProvider({ model: "m", baseUrl: "http://exemplo.com:11434" }),
    (e) => e.code === "OLLAMA_ENDPOINT_DENIED",
  );
});

test("W11 erros mapeados sem vazar chave; catálogo e custo desconhecido", async (t) => {
  const { server, baseUrl } = await mockServer((_req, res, n) =>
    n === 1 ? json(res, 429, {}, { "retry-after": "2" }) : json(res, 503, {}),
  );
  t.after(() => server.close());
  const provider = new OpenAiProvider({
    apiKey: "chave-secreta-teste",
    model: "modelo-teste",
    baseUrl,
    enabled: true,
    allowCustomBaseUrl: true, // mock local explícito (M8)
  });
  const err = await provider.generate(req).catch((e) => e);
  assert.equal(err.code, "QUOTA");
  assert.equal(err.retryAfterMs, 2000);
  assert.ok(!String(err.message).includes("chave-secreta"));
  await assert.rejects(provider.generate(req), (e) => e.code === "UPSTREAM");
  assert.throws(() => validateModelSelection("desconhecido", "m"), /catálogo/);
  assert.throws(() => validateModelSelection("openai", null), /obrigatório/);
  assert.throws(() => validateModelSelection("openai", "m-preview"), /bloqueado/);
  assert.equal(estimateCost("openai", { inputTokens: 1000, outputTokens: 1000 }), null);
  assert.equal(estimateCost("fake", { inputTokens: 1000, outputTokens: 1000 }).amount, 0);
  assert.equal(catalogEntry("ollama").status, "disabled-by-default");
});

test("W11 gateway: retry limitado, circuit breaker, fallback governado, tools negadas", async () => {
  const gwReq = { systemInstruction: "s", messages: [{ role: "user", text: "oi" }] };
  // retry: falha transitória depois sucesso
  let attempts = 0;
  const flaky = {
    name: "fake",
    async generate() {
      attempts += 1;
      if (attempts === 1) throw Object.assign(new Error("UPSTREAM"), { code: "UPSTREAM" });
      return { text: "ok", usage: { inputTokens: 1, outputTokens: 1 } };
    },
  };
  const gw = new LlmGateway(flaky, { maxRetries: 2, sleep: async () => {} });
  assert.equal((await gw.generate(gwReq)).text, "ok");
  assert.equal(gw.ledger.retries, 1);
  // 4xx não retenta
  let calls4xx = 0;
  const bad = {
    name: "fake",
    async generate() {
      calls4xx += 1;
      throw Object.assign(new Error("PROVIDER_ERROR"), { code: "PROVIDER_ERROR" });
    },
  };
  await assert.rejects(
    new LlmGateway(bad, { maxRetries: 3, sleep: async () => {} }).generate(gwReq),
  );
  assert.equal(calls4xx, 1);
  // circuit breaker abre após limiar
  const failing = {
    name: "fake",
    async generate() {
      throw Object.assign(new Error("UPSTREAM"), { code: "UPSTREAM" });
    },
  };
  let now = 0;
  const gwCircuit = new LlmGateway(failing, {
    circuitThreshold: 2,
    circuitCooldownMs: 1000,
    now: () => now,
  });
  await assert.rejects(gwCircuit.generate(gwReq), /UPSTREAM/);
  await assert.rejects(gwCircuit.generate(gwReq), /UPSTREAM/);
  await assert.rejects(gwCircuit.generate(gwReq), /CIRCUIT_OPEN/);
  now += 2000; // half-open: tenta de novo
  await assert.rejects(gwCircuit.generate(gwReq), /UPSTREAM/);
  // fallback só autorizado
  const backup = {
    name: "fake",
    async generate() {
      return { text: "backup", usage: {} };
    },
  };
  await assert.rejects(
    new LlmGateway(failing, { fallbackProviders: [backup], allowFallback: false }).generate(gwReq),
    /UPSTREAM/,
  );
  const gwFallback = new LlmGateway(failing, {
    fallbackProviders: [backup],
    allowFallback: true,
  });
  const viaFallback = await gwFallback.generate(gwReq);
  assert.equal(viaFallback.text, "backup");
  assert.equal(gwFallback.ledger.fallbacks, 1);
  // ferramentas negadas por padrão
  await assert.rejects(gw.generate({ ...gwReq, tools: [{ name: "shell" }] }), /TOOLS_DENIED/);
});
