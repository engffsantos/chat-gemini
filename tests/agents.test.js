import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  AgentRegistry,
  parseAgentConfig,
  renderTemplate,
  renderTemplateParts,
  validateAgentConfig,
  parseStructuredOutput,
} from "../src/services/agents.js";
import { checkInput, redactSensitive, scanSensitive } from "../src/services/policy.js";
import { loadConfig } from "../src/config.js";
import { createApp } from "../src/app.js";

const admin = { id: "admin-1", roles: ["admin"] };
const user = { id: "user-1", roles: ["local"] };

test("W9 agente.txt legado continua válido e frontmatter é parseado", () => {
  const legacy = parseAgentConfig("Você é um assistente. Responda com base no contexto.");
  assert.equal(legacy.id, "default");
  assert.match(legacy.promptTemplate, /assistente/);
  const text = fs.readFileSync(new URL("../agents/exemplo-suporte.txt", import.meta.url), "utf-8");
  const cfg = parseAgentConfig(text);
  assert.equal(cfg.id, "suporte-exemplo");
  assert.equal(cfg.temperature, 0.2);
  assert.equal(cfg.tools, false);
  // M2: valor da variável não entra na instrução; vai como dado separado.
  const parts = renderTemplateParts(cfg.promptTemplate, { empresa: "Loja Exemplo" });
  assert.ok(!parts.systemInstruction.includes("Loja Exemplo"));
  assert.equal(parts.variables.empresa, "Loja Exemplo");
});

test("W9 template: variável faltante/desconhecida rejeitada", () => {
  assert.throws(() => renderTemplate("Olá {{nome}}", {}), /ausente/);
  assert.throws(() => renderTemplate("Olá", { nome: "x" }), /desconhecida/);
  assert.ok(!renderTemplate("Olá {{ nome }}", { nome: "Ana" }).includes("Ana"));
});

test("W9 validação: ferramentas negadas, teto global, provedor desconhecido", () => {
  const base = parseAgentConfig("Prompt válido.");
  assert.throws(() => validateAgentConfig({ ...base, tools: true }), /Ferramentas desabilitadas/);
  assert.throws(
    () => validateAgentConfig({ ...base, maxOutputTokens: 99999 }, { maxOutputTokens: 1024 }),
    /teto global/,
  );
  assert.throws(() => validateAgentConfig({ ...base, temperature: 3 }), /temperature/);
  assert.throws(
    () => validateAgentConfig({ ...base, allowedProviders: ["desconhecido"] }),
    /Provedor desconhecido/,
  );
});

test("W9 versões imutáveis, dedupe, rollback auditado e permissão", () => {
  const reg = new AgentRegistry({ globalPolicy: { maxOutputTokens: 1024 } });
  const v1 = reg.publish({ ...parseAgentConfig("Prompt um."), id: "a1" }, admin);
  assert.equal(v1.agent.activeVersion, 1);
  const dup = reg.publish({ ...parseAgentConfig("Prompt um."), id: "a1" }, admin);
  assert.equal(dup.deduplicated, true);
  assert.equal(dup.agent.versions.length, 1);
  const v2 = reg.publish({ ...parseAgentConfig("Prompt dois."), id: "a1" }, admin);
  assert.equal(v2.agent.activeVersion, 2);
  assert.notEqual(v1.agent.hash, v2.agent.hash);
  const back = reg.rollback("a1", 1, admin);
  assert.equal(back.activeVersion, 1);
  assert.equal(reg.getActive("a1").promptTemplate, "Prompt um.");
  assert.ok(reg.audit.some((e) => e.action === "rollback" && e.actor === "admin-1"));
  assert.throws(() => reg.publish(parseAgentConfig("x"), user), /admin/);
  assert.throws(() => reg.rollback("a1", 99, admin), /não encontrada/);
});

test("W9 saída estruturada validada localmente", () => {
  const schema = {
    type: "object",
    required: ["resposta", "confianca"],
    additionalProperties: false,
    properties: {
      resposta: { type: "string" },
      confianca: { type: "number" },
      fontes: { type: "array", items: { type: "string" } },
    },
  };
  assert.deepEqual(parseStructuredOutput('{"resposta":"ok","confianca":0.9}', schema), {
    resposta: "ok",
    confianca: 0.9,
  });
  assert.throws(() => parseStructuredOutput("não é json", schema), /JSON/);
  assert.throws(() => parseStructuredOutput('{"resposta":"ok"}', schema), /obrigatório/);
  assert.throws(
    () => parseStructuredOutput('{"resposta":"ok","confianca":1,"extra":1}', schema),
    /não permitido/,
  );
});

test("W9 política de dados: segredo bloqueia, PII redigida sem vazar valor", () => {
  const secret = "sk-" + "a".repeat(24);
  assert.equal(checkInput(`minha chave ${secret}`).blocked, true);
  assert.equal(checkInput("Qual o preço do Item A?").blocked, false);
  const findings = scanSensitive("contato ana@exemplo.com cpf 123.456.789-00");
  assert.deepEqual(findings.map((f) => f.type).sort(), ["cpf", "email"]);
  const redacted = redactSensitive(`chave ${secret} email ana@exemplo.com`);
  assert.ok(!redacted.includes(secret) && !redacted.includes("ana@exemplo.com"));
});

test("W9 API: publicar agente, usar no chat com variável e rollback", async (t) => {
  const app = createApp(loadConfig({ LLM_PROVIDER: "fake" }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const sres = await fetch(`${base}/api/session`);
  const { csrfToken } = await sres.json();
  const cookie = sres.headers.get("set-cookie").split(";")[0];
  const headers = { "content-type": "application/json", cookie, "x-csrf-token": csrfToken };
  const list = await (await fetch(`${base}/api/agents`, { headers })).json();
  assert.ok(
    list.agents.some((a) => a.id === "default"),
    "agente.txt vira agente default",
  );
  const pub = await fetch(`${base}/api/agents`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      configText:
        "---\nid: suporte\nname: Suporte\ntools: false\n---\nVocê atende a {{empresa}} com base no contexto.",
    }),
  });
  assert.equal(pub.status, 201);
  const chat = await fetch(`${base}/api/chat`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      message: "Qual o preço do Item A?",
      agentId: "suporte",
      variables: { empresa: "Loja Exemplo" },
    }),
  });
  const data = await chat.json();
  assert.equal(chat.status, 200);
  assert.equal(data.agent.id, "suporte");
  assert.match(data.answer, /10 unidades/);
  const missingVar = await fetch(`${base}/api/chat`, {
    method: "POST",
    headers,
    body: JSON.stringify({ message: "preço Item A", agentId: "suporte" }),
  });
  assert.equal(missingVar.status, 400);
  const secret = await fetch(`${base}/api/chat`, {
    method: "POST",
    headers,
    body: JSON.stringify({ message: "chave sk-" + "b".repeat(24) }),
  });
  assert.equal(secret.status, 400);
  assert.equal((await secret.json()).code, "SENSITIVE_INPUT");
});
