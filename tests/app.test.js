import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { loadConfig } from "../src/config.js";
import { createApp } from "../src/app.js";
import { ContextService } from "../src/services/context.js";
import { FakeProvider } from "../src/providers/fake.js";

async function start(configOverrides = {}, appOverrides = {}) {
  const config = { ...loadConfig({ LLM_PROVIDER: "fake" }), ...configOverrides };
  const app = createApp(config, appOverrides);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { app, server, base, config };
}

async function session(base) {
  const res = await fetch(`${base}/api/session`);
  const data = await res.json();
  const cookie = res.headers.get("set-cookie").split(";")[0];
  return { cookie, csrf: data.csrfToken, data };
}
const post = (base, route, { cookie, csrf, body } = {}) =>
  fetch(`${base}${route}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
      ...(csrf ? { "x-csrf-token": csrf } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

test("config: fake sem chave; gemini exige modelo explícito; host externo exige token", () => {
  assert.equal(loadConfig({}).provider, "fake");
  assert.throws(
    () =>
      loadConfig({ LLM_PROVIDER: "gemini", ENABLE_REAL_PROVIDERS: "true", GEMINI_API_KEY: "x" }),
    /GEMINI_MODEL/,
  );
  assert.throws(
    () =>
      loadConfig({
        LLM_PROVIDER: "gemini",
        ENABLE_REAL_PROVIDERS: "true",
        GEMINI_API_KEY: "x",
        GEMINI_MODEL: "m-preview",
      }),
    /preview/,
  );
  assert.throws(() => loadConfig({ HOST: "0.0.0.0" }), /APP_ACCESS_TOKEN/);
});

test("health, ready, headers de segurança e CSP sem origem externa", async (t) => {
  const { server, base } = await start();
  t.after(() => server.close());
  const res = await fetch(`${base}/health`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-security-policy"), /default-src 'self'/);
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.equal(res.headers.get("access-control-allow-origin"), null);
  assert.equal((await fetch(`${base}/ready`)).status, 200);
});

test("chat fake responde do contexto e abstém-se sem evidência", async (t) => {
  const { server, base } = await start();
  t.after(() => server.close());
  const s = await session(base);
  const ok = await post(base, "/api/chat", {
    ...s,
    body: { message: "Qual o preço do Item A?" },
  });
  assert.equal(ok.status, 200);
  const data = await ok.json();
  assert.match(data.answer, /10 unidades/);
  assert.equal(data.provider, "fake");
  const unknown = await post(base, "/api/chat", {
    ...s,
    body: { message: "Qual a capital da França?" },
  });
  assert.match((await unknown.json()).answer, /Não encontrei/);
});

test("validação: sem sessão 401, sem CSRF 403, corpo inválido 400, longo 413", async (t) => {
  const { server, base } = await start({ maxMessageChars: 10 });
  t.after(() => server.close());
  assert.equal((await post(base, "/api/chat", { body: { message: "oi" } })).status, 401);
  const s = await session(base);
  assert.equal(
    (await post(base, "/api/chat", { cookie: s.cookie, body: { message: "oi" } })).status,
    403,
  );
  assert.equal((await post(base, "/api/chat", { ...s, body: { message: 123 } })).status, 400);
  assert.equal(
    (await post(base, "/api/chat", { ...s, body: { message: "oi", extra: 1 } })).status,
    400,
  );
  assert.equal(
    (await post(base, "/api/chat", { ...s, body: { message: "x".repeat(11) } })).status,
    413,
  );
});

test("sessões isoladas: histórico e reset de A não afetam B (M3)", async (t) => {
  // Fake não retém conteúdo (M6); o teste captura via wrapper próprio.
  const seen = [];
  const fake = new FakeProvider();
  const provider = {
    name: "fake",
    generate: async (req) => {
      seen.push(req);
      return fake.generate(req);
    },
  };
  const { server, base } = await start({}, { provider });
  t.after(() => server.close());
  const a = await session(base);
  const b = await session(base);
  await post(base, "/api/chat", { ...a, body: { message: "Marcador A_ONLY preço Item A" } });
  await post(base, "/api/chat", { ...b, body: { message: "preço Item B" } });
  const bCall = JSON.stringify(seen[1].messages);
  assert.ok(!bCall.includes("A_ONLY"), "histórico de A vazou para B");
  await post(base, "/api/reset", { ...a });
  await post(base, "/api/chat", { ...b, body: { message: "e o horário?" } });
  const bAfter = JSON.stringify(seen.at(-1).messages);
  assert.match(bAfter, /preço Item B/, "reset de A apagou histórico de B");
});

test("rate limit por sessão responde 429 sem chamar o provedor", async (t) => {
  const provider = new FakeProvider();
  const { server, base } = await start({ rateLimitPerMinute: 2 }, { provider });
  t.after(() => server.close());
  const s = await session(base);
  await post(base, "/api/chat", { ...s, body: { message: "preço Item A" } });
  await post(base, "/api/chat", { ...s, body: { message: "preço Item B" } });
  const third = await post(base, "/api/chat", { ...s, body: { message: "preço Item A" } });
  assert.equal(third.status, 429);
  assert.equal(provider.calls.length, 2);
});

test("login com token rotaciona sessão e protege rotas", async (t) => {
  const { server, base } = await start({ accessToken: "segredo-teste-com-mais-de-32-caracteres" });
  t.after(() => server.close());
  const s = await session(base);
  assert.equal(s.data.authRequired, true);
  assert.equal(
    (await post(base, "/api/chat", { ...s, body: { message: "preço Item A" } })).status,
    401,
  );
  const login = await post(base, "/api/login", {
    cookie: s.cookie,
    csrf: s.csrf,
    body: { token: "segredo-teste-com-mais-de-32-caracteres" },
  });
  assert.equal(login.status, 200);
  const newCookie = login.headers.get("set-cookie").split(";")[0];
  assert.notEqual(newCookie, s.cookie);
  const { csrfToken } = await login.json();
  const chat = await post(base, "/api/chat", {
    cookie: newCookie,
    csrf: csrfToken,
    body: { message: "preço Item A" },
  });
  assert.equal(chat.status, 200);
});

test("contexto: symlink rejeitado e limite de tamanho aplicado", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cg-ctx-"));
  fs.writeFileSync(path.join(dir, "base.txt"), "fato sintético");
  fs.symlinkSync("/etc/hostname", path.join(dir, "evil.txt"));
  assert.throws(() => new ContextService(dir).load(), /rejeitado/);
  fs.unlinkSync(path.join(dir, "evil.txt"));
  assert.throws(() => new ContextService(dir, { maxBytes: 4 }).load(), /limite/);
  const loaded = new ContextService(dir).load();
  assert.equal(loaded.documents.length, 1);
  assert.match(loaded.documents[0].sha256, /^[a-f0-9]{64}$/);
});

test("frontend: sem CDN, pt-BR, usuário via textContent, sanitização presente", () => {
  const html = fs.readFileSync(new URL("../public/index.html", import.meta.url), "utf-8");
  const js = fs.readFileSync(new URL("../public/app.js", import.meta.url), "utf-8");
  assert.match(html, /lang="pt-BR"/);
  assert.ok(!/https?:\/\//.test(html), "HTML não deve referenciar origem externa");
  assert.match(html, /aria-live="polite"/);
  assert.match(js, /content\.textContent = text/);
  assert.match(js, /DOMPurify\.sanitize/);
  assert.ok(!html.includes("criptografia de ponta a ponta</") || html.includes("sem promessas"));
});

test("revisão: Host arbitrário rejeitado, token curto recusado, cookie malformado não dá 500", async (t) => {
  assert.throws(() => loadConfig({ APP_ACCESS_TOKEN: "curto" }), /32 caracteres/);
  assert.throws(
    () =>
      loadConfig({
        HOST: "0.0.0.0",
        APP_ACCESS_TOKEN: "x".repeat(40),
        APP_ADMIN_TOKEN: "y".repeat(40),
      }),
    /COOKIE_SECURE/,
  );
  const { server, base } = await start();
  t.after(() => server.close());
  const evilStatus = await new Promise((resolve) => {
    const req = http.get(`${base}/api/session`, { headers: { host: "evil.example" } }, (res) =>
      resolve(res.statusCode),
    );
    req.on("error", () => resolve(0));
  });
  assert.equal(evilStatus, 403);
  const bad = await fetch(`${base}/api/session`, { headers: { cookie: "cg_session=%E0%A4%A" } });
  assert.equal(bad.status, 200);
});

test("revisão: flood anônimo não expulsa sessão autenticada", async (t) => {
  const { server, base } = await start({
    accessToken: "t".repeat(40),
    maxSessions: 3,
  });
  t.after(() => server.close());
  const s = await session(base);
  const login = await post(base, "/api/login", {
    cookie: s.cookie,
    csrf: s.csrf,
    body: { token: "t".repeat(40) },
  });
  const authCookie = login.headers.get("set-cookie").split(";")[0];
  const { csrfToken } = await login.json();
  for (let i = 0; i < 5; i++) await session(base);
  const chat = await post(base, "/api/chat", {
    cookie: authCookie,
    csrf: csrfToken,
    body: { message: "preço Item A" },
  });
  assert.equal(chat.status, 200);
});

test("limita leituras caras de catálogo e auditoria por IP", async (t) => {
  const { server, base } = await start();
  t.after(() => server.close());
  const s = await session(base);
  for (const route of ["/api/knowledge", "/api/knowledge/audit"]) {
    for (let i = 0; i < 60; i++) {
      const response = await fetch(base + route, { headers: { cookie: s.cookie } });
      assert.equal(response.status, 200);
      await response.arrayBuffer();
    }
    const denied = await fetch(base + route, { headers: { cookie: s.cookie } });
    assert.equal(denied.status, 429, route);
    assert.equal((await denied.json()).code, "RATE");
  }
});

test("limita rotas de arquivos vendor sem exigir autenticação", async (t) => {
  const { server, base } = await start();
  t.after(() => server.close());
  for (const route of ["/vendor/marked/marked.umd.js", "/vendor/dompurify/purify.min.js"]) {
    for (let i = 0; i < 120; i++) {
      const response = await fetch(base + route);
      assert.equal(response.status, 200);
      await response.arrayBuffer();
    }
    const denied = await fetch(base + route);
    assert.equal(denied.status, 429, route);
  }
});

test("isolamento de recursos cross-origin mantém cache privado bloqueado", async (t) => {
  const { server, base } = await start();
  t.after(() => server.close());
  const response = await fetch(base);
  assert.equal(response.headers.get("cross-origin-embedder-policy"), "require-corp");
  assert.match(response.headers.get("cache-control"), /no-store/);
});
