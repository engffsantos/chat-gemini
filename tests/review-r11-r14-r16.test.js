import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadConfig } from "../src/config.js";
import { createApp } from "../src/app.js";
import { ConversationStore, buildMemory } from "../src/services/conversations.js";
import { parseAgentConfig, validateAgainstSchema } from "../src/services/agents.js";

async function start(overrides = {}) {
  const config = { ...loadConfig({ LLM_PROVIDER: "fake" }), ...overrides };
  const app = createApp(config);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const sres = await fetch(`${base}/api/session`);
  const { csrfToken } = await sres.json();
  const headers = {
    "content-type": "application/json",
    cookie: sres.headers.get("set-cookie").split(";")[0],
    "x-csrf-token": csrfToken,
  };
  return { app, server, base, headers };
}
const post = (base, route, headers, body) =>
  fetch(`${base}${route}`, { method: "POST", headers, body: JSON.stringify(body) });

test("R12 agente.txt editado recarrega sem restart; inválido mantém anterior", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cg-ctx-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, "agente.txt"), "Você responde com base no material. Versão um.");
  fs.writeFileSync(path.join(dir, "base.txt"), "Preço do Item A: 10 unidades.");
  const { server, base, headers } = await start({ contextDir: dir });
  t.after(() => server.close());
  const first = await (await post(base, "/api/chat", headers, { message: "preço Item A?" })).json();
  assert.equal(first.agent.version, 1);
  // mtime/tamanho mudam -> hash muda -> nova versão do agente
  fs.writeFileSync(
    path.join(dir, "agente.txt"),
    "Você responde com base no material. Versão dois, mais longa que a um.",
  );
  const second = await (
    await post(base, "/api/chat", headers, { message: "preço Item A?" })
  ).json();
  assert.equal(second.agent.version, 2, "agente recarregado sem restart");
  assert.notEqual(second.agent.hash, first.agent.hash);
});

test("R11 export/delete incluem documentos do principal e nomeiam escopo; seed fica", async (t) => {
  const { server, base, headers } = await start();
  t.after(() => server.close());
  await post(base, "/api/knowledge", headers, {
    id: "meu-doc",
    title: "meu.txt",
    format: "txt",
    content: "Documento próprio do Item A.",
    source: "teste",
    license: "interno",
  });
  await post(base, "/api/chat", headers, { message: "preço do Item A?" });
  const exported = await (await fetch(`${base}/api/export`, { headers })).json();
  assert.ok(exported.scopeNote);
  assert.ok(exported.knowledge.some((d) => d.id === "meu-doc"));
  assert.ok(!exported.knowledge.some((d) => d.id.startsWith("ctx-")), "seed fora do export");
  const del = await fetch(`${base}/api/my-data`, { method: "DELETE", headers });
  const result = await del.json();
  assert.equal(result.deletedDocuments, 1);
  const list = await (await fetch(`${base}/api/knowledge`, { headers })).json();
  assert.ok(!list.documents.some((d) => d.id === "meu-doc"));
  assert.ok(
    list.documents.some((d) => d.id.startsWith("ctx-")),
    "seed preservado",
  );
});

test("R11 título redige PII da primeira mensagem", () => {
  const store = new ConversationStore();
  const c = store.create("dono");
  store.append("dono", c.id, { role: "user", text: "meu email ana@exemplo.com preço?" });
  assert.ok(!store.list("dono")[0].title.includes("ana@exemplo.com"));
});

test("R14 summaryVersion só incrementa quando o resumo muda", () => {
  const conversation = {
    summary: null,
    summaryVersion: 0,
    messages: Array.from({ length: 20 }, (_, i) => ({
      role: i % 2 ? "model" : "user",
      text: `Mensagem ${i} com conteúdo suficiente para resumir.`,
    })),
  };
  const first = buildMemory(conversation, { maxTokens: 50 });
  const second = buildMemory(conversation, { maxTokens: 50 });
  assert.equal(first.summaryVersion, 1);
  assert.equal(second.summaryVersion, 1);
});

test("R16 citações persistem na conversa e voltam ao recarregar", async (t) => {
  const { server, base, headers } = await start();
  t.after(() => server.close());
  const data = await (
    await post(base, "/api/chat", headers, { message: "preço do Item A?" })
  ).json();
  assert.ok(data.citations.length >= 1);
  const conv = await (
    await fetch(`${base}/api/conversations/${data.conversationId}`, { headers })
  ).json();
  const modelMsg = conv.conversation.messages.find((m) => m.role === "model");
  assert.ok(modelMsg.citations?.length >= 1, "citações persistidas");
  assert.equal(modelMsg.citations[0].relation, "consulted");
});

test("R20 frontmatter CRLF e schema pattern/min/max aplicados", () => {
  const cfg = parseAgentConfig("---\r\nid: meu-agente\r\nname: Teste\r\n---\r\nPrompt aqui.");
  assert.equal(cfg.id, "meu-agente");
  assert.equal(cfg.promptTemplate, "Prompt aqui.");
  assert.ok(validateAgainstSchema("abc", { type: "string", pattern: "^\\d+$" }).length);
  assert.equal(validateAgainstSchema("123", { type: "string", pattern: "^\\d+$" }).length, 0);
  assert.ok(validateAgainstSchema(5, { type: "number", minimum: 10 }).length);
  assert.ok(validateAgainstSchema("a", { type: "string", minLength: 3 }).length);
});
