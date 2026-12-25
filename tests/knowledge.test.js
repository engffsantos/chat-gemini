import test from "node:test";
import assert from "node:assert/strict";
import { KnowledgeCatalog, csvToText, sha256 } from "../src/services/knowledge.js";
import { loadConfig } from "../src/config.js";
import { createApp } from "../src/app.js";

const admin = { id: "admin-1", roles: ["admin", "local"] };
const alice = { id: "alice", roles: ["local"] };
const bob = { id: "bob", roles: ["local"] };
const base = {
  title: "Manual",
  format: "txt",
  source: "teste sintético",
  license: "uso interno",
};

test("W7 catálogo: metadados, hash, dedupe sem nova versão e versionamento", () => {
  const cat = new KnowledgeCatalog();
  const a = cat.ingest({ ...base, id: "manual", content: "Preço do Item A: 10." }, admin);
  assert.equal(a.deduplicated, false);
  assert.match(a.doc.sha256, /^[a-f0-9]{64}$/);
  assert.equal(a.doc.sha256, sha256("Preço do Item A: 10."));
  assert.equal(a.doc.activeVersion, 1);
  const dup = cat.ingest({ ...base, id: "manual", content: "Preço do Item A: 10." }, admin);
  assert.equal(dup.deduplicated, true);
  assert.equal(dup.doc.versions.length, 1, "mesmos bytes não duplicam versão (M61)");
  const v2 = cat.ingest({ ...base, id: "manual", content: "Preço do Item A: 12." }, admin);
  assert.equal(v2.doc.activeVersion, 2);
  assert.equal(cat.authorizedContent(admin)[0].text, "Preço do Item A: 12.");
  const restored = cat.restoreVersion(admin, "manual", 1);
  assert.equal(restored.activeVersion, 1);
  assert.equal(cat.authorizedContent(admin)[0].text, "Preço do Item A: 10.");
  assert.equal(cat.verifyIntegrity("manual").valid, true);
});

test("W7 ACL antes da inferência: sem permissão não lista nem recebe conteúdo", () => {
  const cat = new KnowledgeCatalog();
  cat.ingest(
    { ...base, id: "segredo", content: "CANARIO_ACL_123 valor reservado", owner: "alice" },
    admin,
  );
  assert.equal(cat.listAuthorized(bob).length, 0);
  assert.equal(cat.authorizedContent(bob).length, 0);
  assert.equal(cat.getAuthorized(bob, "segredo"), null);
  assert.equal(cat.authorizedContent(alice).length, 1);
  // Não-admin não ingere em nome de outro (proveniência/poisoning, M46)
  assert.throws(
    () => cat.ingest({ ...base, content: "x", owner: "alice" }, bob),
    /exige papel admin/,
  );
});

test("W7 formatos: md/csv seguros, pdf/docx rejeitados, CSV-injection neutralizada", () => {
  const cat = new KnowledgeCatalog();
  const md = cat.ingest({ ...base, id: "guia", format: "md", content: "# Guia\nTexto." }, admin);
  assert.equal(md.doc.format, "md");
  const csv = cat.ingest(
    { ...base, id: "tabela", format: "csv", content: 'item,preco\nA,10\nB,"=cmd()"' },
    admin,
  );
  assert.equal(csv.doc.format, "csv");
  const text = cat.authorizedContent(admin, { ids: ["tabela"] })[0].text;
  assert.match(text, /item: A; preco: 10/);
  assert.match(text, /'=cmd/, "fórmula CSV deve ser neutralizada");
  assert.equal(csvToText("a,b\n1,2"), "a: 1; b: 2");
  for (const format of ["pdf", "docx", "exe"])
    assert.throws(
      () => cat.ingest({ ...base, format, content: "x" }, admin),
      (e) => e.code === "FORMAT_NOT_SUPPORTED",
    );
  assert.throws(() => cat.ingest({ ...base, content: "a\0b" }, admin), /binário/);
  assert.throws(
    () => cat.ingest({ title: "x", format: "txt", content: "x" }, admin),
    /Metadado obrigatório/,
  );
});

test("W7 citações verificáveis, exclusão e auditoria sem conteúdo", () => {
  const cat = new KnowledgeCatalog();
  cat.ingest({ ...base, id: "manual", content: "Prazo de troca: 7 dias." }, admin);
  const ok = cat.verifyCitation(admin, {
    docId: "manual",
    version: 1,
    excerpt: "Prazo de troca: 7 dias.",
  });
  assert.equal(ok.valid, true);
  assert.equal(
    cat.verifyCitation(admin, { docId: "manual", version: 1, excerpt: "inventado" }).valid,
    false,
  );
  assert.equal(
    cat.verifyCitation(admin, { docId: "manual", version: 99, excerpt: "Prazo" }).valid,
    false,
  );
  assert.equal(
    cat.verifyCitation(bob, { docId: "manual", version: 1, excerpt: "Prazo" }).valid,
    false,
    "citação de documento sem ACL não resolve",
  );
  assert.throws(() => cat.delete(bob, "manual"), /Sem permissão/);
  cat.delete(admin, "manual");
  assert.equal(cat.listAuthorized(admin).length, 0);
  assert.equal(
    cat.verifyCitation(admin, { docId: "manual", version: 1, excerpt: "Prazo" }).valid,
    false,
  );
  const audit = cat.auditLog(admin);
  assert.ok(audit.some((e) => e.action === "ingest"));
  assert.ok(audit.some((e) => e.action === "delete"));
  assert.ok(!JSON.stringify(audit).includes("Prazo de troca"), "auditoria sem conteúdo");
  assert.throws(() => cat.auditLog(bob), /admin/);
});

test("W7 API: ingestão, listagem autorizada, citação na resposta e exclusão", async (t) => {
  const app = createApp(loadConfig({ LLM_PROVIDER: "fake" }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  t.after(() => server.close());
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const sres = await fetch(`${baseUrl}/api/session`);
  const { csrfToken } = await sres.json();
  const cookie = sres.headers.get("set-cookie").split(";")[0];
  const headers = { "content-type": "application/json", cookie, "x-csrf-token": csrfToken };
  const ingest = await fetch(`${baseUrl}/api/knowledge`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      id: "extra",
      title: "extra.txt",
      format: "txt",
      content: "Código do Item A: A-001 confirmado.",
      source: "teste",
      license: "interno",
    }),
  });
  assert.equal(ingest.status, 201);
  const list = await (await fetch(`${baseUrl}/api/knowledge`, { headers })).json();
  assert.ok(list.documents.some((d) => d.id === "extra" && d.sha256));
  assert.ok(
    list.documents.some((d) => d.id.startsWith("ctx-")),
    "context/ semeado no catálogo",
  );
  const chat = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers,
    body: JSON.stringify({ message: "Qual o preço do Item A?" }),
  });
  const data = await chat.json();
  assert.match(data.answer, /10 unidades/);
  assert.ok(data.citations.length >= 1 && data.citations[0].sha256);
  const del = await fetch(`${baseUrl}/api/knowledge/extra`, { method: "DELETE", headers });
  assert.equal(del.status, 200);
  const after = await (await fetch(`${baseUrl}/api/knowledge`, { headers })).json();
  assert.ok(!after.documents.some((d) => d.id === "extra"));
});

test("CSV rejeita valores não textuais e tamanho acima da fronteira de entrada", () => {
  assert.throws(() => csvToText({ length: 3, 0: "x" }), /inválido/i);
  assert.throws(() => csvToText("a".repeat(128 * 1024 + 1)), /excede/i);
});

test("CSV escapa barras invertidas antes de separadores", () => {
  assert.equal(csvToText("a,b\nfoo\\|bar,2"), "a: foo\\\\\\|bar; b: 2");
});

test("CSV limita amplificação na repetição de cabeçalhos por linha", () => {
  const header = "a".repeat(1024);
  const csv = header + "\n" + "x\n".repeat(1024);
  assert.throws(() => csvToText(csv), /excede/i);
});
