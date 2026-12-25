import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { ConversationStore, buildMemory } from "../src/services/conversations.js";
import { loadConfig } from "../src/config.js";
import { createApp } from "../src/app.js";

async function start() {
  const app = createApp(loadConfig({ LLM_PROVIDER: "fake" }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  return { server, base: `http://127.0.0.1:${server.address().port}` };
}
async function session(base) {
  const res = await fetch(`${base}/api/session`);
  const data = await res.json();
  return { cookie: res.headers.get("set-cookie").split(";")[0], csrf: data.csrfToken };
}
const call = (base, path, s, { method = "GET", body } = {}) =>
  fetch(`${base}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      cookie: s.cookie,
      ...(method !== "GET" ? { "x-csrf-token": s.csrf } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

test("W10 store: isolamento por dono, feedback redigido, export/delete, retenção", () => {
  let now = 1_000_000;
  const store = new ConversationStore({ now: () => now });
  const c = store.create("sessao-a", { title: "Teste" });
  store.append("sessao-a", c.id, { role: "user", text: "preço Item A" });
  assert.equal(store.get("sessao-b", c.id), null, "ID alheio é negado");
  assert.equal(store.list("sessao-b").length, 0);
  const fb = store.addFeedback("sessao-a", {
    conversationId: c.id,
    rating: "down",
    comment: "meu email ana@exemplo.com",
  });
  assert.ok(fb.id);
  const exported = store.exportOwner("sessao-a");
  assert.equal(exported.conversations.length, 1);
  assert.ok(!JSON.stringify(exported).includes("ana@exemplo.com"), "feedback redigido");
  now += 10_000;
  assert.equal(store.purgeExpired(5_000).removed, 1);
  assert.equal(store.list("sessao-a").length, 0);
});

test("W10 memória por tokens com resumo marcado e truncagem", () => {
  const conversation = {
    messages: Array.from({ length: 20 }, (_, i) => ({
      role: i % 2 ? "model" : "user",
      text: `Mensagem ${i} sobre o Item A com detalhes suficientes para ocupar espaço. `.repeat(4),
    })),
    summaryVersion: 0,
  };
  const memory = buildMemory(conversation, { maxTokens: 200 });
  assert.equal(memory.truncated, true);
  assert.match(memory.summary, /dado não confiável/);
  assert.ok(memory.summaryVersion >= 1);
  assert.ok(memory.recent.length < 20);
  assert.equal(memory.recent[0].role, "user");
});

test("W10 API: múltiplas conversas não misturam histórico; export/delete/usage", async (t) => {
  const { server, base } = await start();
  t.after(() => server.close());
  const s = await session(base);
  const c1 = (
    await (await call(base, "/api/conversations", s, { method: "POST", body: {} })).json()
  ).conversation;
  const c2 = (
    await (await call(base, "/api/conversations", s, { method: "POST", body: {} })).json()
  ).conversation;
  const chat1 = await (
    await call(base, "/api/chat", s, {
      method: "POST",
      body: { message: "MARCADOR_C1 preço Item A", conversationId: c1.id },
    })
  ).json();
  assert.equal(chat1.conversationId, c1.id);
  await call(base, "/api/chat", s, {
    method: "POST",
    body: { message: "preço Item B", conversationId: c2.id },
  });
  const got1 = (await (await call(base, `/api/conversations/${c1.id}`, s)).json()).conversation;
  const got2 = (await (await call(base, `/api/conversations/${c2.id}`, s)).json()).conversation;
  assert.ok(JSON.stringify(got1.messages).includes("MARCADOR_C1"));
  assert.ok(!JSON.stringify(got2.messages).includes("MARCADOR_C1"));
  // outra sessão não acessa
  const other = await session(base);
  assert.equal((await call(base, `/api/conversations/${c1.id}`, other)).status, 404);
  const fb = await call(base, `/api/conversations/${c1.id}/feedback`, s, {
    method: "POST",
    body: { rating: "up" },
  });
  assert.equal(fb.status, 201);
  const usage = await (await call(base, "/api/usage", s)).json();
  assert.equal(usage.mine.conversations, 2);
  assert.ok(usage.ledger.calls >= 2);
  const exported = await (await call(base, "/api/export", s)).json();
  assert.equal(exported.conversations.length, 2);
  const del = await call(base, "/api/my-data", s, { method: "DELETE" });
  assert.equal(del.status, 200);
  const after = await (await call(base, "/api/conversations", s)).json();
  assert.equal(after.conversations.length, 0);
});

test("W10 streaming SSE entrega tokens e done com citações", async (t) => {
  const { server, base } = await start();
  t.after(() => server.close());
  const s = await session(base);
  const res = await call(base, "/api/chat/stream", s, {
    method: "POST",
    body: { message: "Qual o preço do Item A?" },
  });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /text\/event-stream/);
  const text = await res.text();
  assert.match(text, /event: token/);
  assert.match(text, /event: done/);
  assert.match(text, /10 unidades/);
  assert.match(text, /citations/);
});

test("W10 frontend: estados, cancelamento, acessibilidade e responsivo (estático)", () => {
  const html = fs.readFileSync(new URL("../public/index.html", import.meta.url), "utf-8");
  const js = fs.readFileSync(new URL("../public/app.js", import.meta.url), "utf-8");
  const css = fs.readFileSync(new URL("../public/styles.css", import.meta.url), "utf-8");
  assert.match(html, /skip-link/);
  assert.match(html, /role="alert"/);
  assert.match(html, /id="loading"/);
  assert.match(html, /id="chat-empty"/);
  assert.match(html, /id="cancel"/);
  assert.match(html, /aria-label="Conversas e dados"/);
  assert.match(js, /AbortController/);
  assert.match(js, /\/api\/chat\/stream/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /@media \(max-width: 760px\)/);
  assert.match(css, /:focus-visible/);
  assert.ok(!/https?:\/\//.test(html));
});
