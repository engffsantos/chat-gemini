import test from "node:test";
import assert from "node:assert/strict";
import { KnowledgeCatalog, sha256 } from "../src/services/knowledge.js";
import { loadConfig } from "../src/config.js";
import { createApp } from "../src/app.js";

const admin = { id: "local-admin", roles: ["local", "admin"] };
const access = { id: "access-user", roles: ["local"] };
const base = { title: "Manual", format: "txt", source: "teste", license: "interno" };

test("R3 ingestão só admin: access-user não ingere nem define classification/acl", () => {
  const cat = new KnowledgeCatalog();
  assert.throws(
    () => cat.ingest({ ...base, id: "x", content: "texto", classification: "public" }, access),
    (e) => e.code === "FORBIDDEN",
  );
  assert.throws(
    () => cat.ingest({ ...base, id: "x", content: "texto", acl: { roles: ["local"] } }, access),
    (e) => e.code === "FORBIDDEN",
  );
  assert.equal(cat.listAuthorized(admin).length, 0);
});

test("R3 ACL com papel/usuário inventado é rejeitada mesmo para admin", () => {
  const cat = new KnowledgeCatalog();
  assert.throws(
    () => cat.ingest({ ...base, id: "x", content: "t", acl: { roles: ["superuser"] } }, admin),
    /papel desconhecido/,
  );
  assert.throws(
    () => cat.ingest({ ...base, id: "x", content: "t", acl: { users: ["mallory"] } }, admin),
    /usuário desconhecido/,
  );
  const ok = cat.ingest({ ...base, id: "x", content: "t", acl: { roles: ["local"] } }, admin);
  assert.equal(ok.doc.acl.roles[0], "local");
});

test("R3 confidential com ACL local não é legível por access-user", () => {
  const cat = new KnowledgeCatalog();
  cat.ingest(
    {
      ...base,
      id: "sig",
      content: "reservado",
      classification: "confidential",
      acl: { roles: ["local"] },
    },
    admin,
  );
  assert.equal(cat.listAuthorized(access).length, 0);
  assert.equal(cat.authorizedContent(access).length, 0);
  assert.equal(cat.listAuthorized(admin).length, 1);
});

test("R13 versão após restore é max+1, sem colisão", () => {
  const cat = new KnowledgeCatalog();
  cat.ingest({ ...base, id: "d", content: "v1" }, admin);
  cat.ingest({ ...base, id: "d", content: "v2" }, admin);
  cat.ingest({ ...base, id: "d", content: "v3" }, admin);
  cat.restoreVersion(admin, "d", 1);
  const next = cat.ingest({ ...base, id: "d", content: "v4 novo" }, admin);
  assert.equal(next.doc.activeVersion, 4);
  assert.deepEqual(
    next.doc.versions.map((v) => v.version),
    [1, 2, 3, 4],
  );
});

test("R13 delete de um doc não apaga byHash/tombstone de outro com mesmo conteúdo", () => {
  const cat = new KnowledgeCatalog();
  cat.ingest({ ...base, id: "a", content: "mesmo texto" }, admin);
  cat.ingest({ ...base, id: "b", content: "mesmo texto" }, admin);
  cat.delete(admin, "a");
  // b continua deduplicando pelo hash e legível
  const dup = cat.ingest({ ...base, content: "mesmo texto" }, admin);
  assert.equal(dup.deduplicated, true);
  assert.equal(dup.doc.id, "b");
  assert.equal(cat.listAuthorized(admin).length, 1);
});

test("R12 seed rejeitado audita uma vez por hash", () => {
  const cat = new KnowledgeCatalog();
  const secret = "chave " + "sk-" + "A".repeat(24);
  const docs = [{ name: "ruim.txt", text: secret, sha256: sha256(secret) }];
  cat.syncSeed(docs);
  cat.syncSeed(docs);
  cat.syncSeed(docs);
  const rejected = cat.auditLog(admin).filter((e) => e.action === "seed_rejected");
  assert.equal(rejected.length, 1);
});

test("R2/R3 API: token de acesso não ingere/exclui conhecimento; admin sim", async (t) => {
  const config = {
    ...loadConfig({ LLM_PROVIDER: "fake" }),
    accessToken: "a".repeat(40),
    adminToken: "b".repeat(40),
  };
  const app = createApp(config);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  t.after(() => server.close());
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const login = async (token) => {
    const sres = await fetch(`${baseUrl}/api/session`);
    const { csrfToken } = await sres.json();
    const cookie = sres.headers.get("set-cookie").split(";")[0];
    const res = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie, "x-csrf-token": csrfToken },
      body: JSON.stringify({ token }),
    });
    const data = await res.json();
    return {
      "content-type": "application/json",
      cookie: res.headers.get("set-cookie").split(";")[0],
      "x-csrf-token": data.csrfToken,
    };
  };
  const doc = {
    id: "extra",
    title: "e.txt",
    format: "txt",
    content: "dado",
    source: "t",
    license: "i",
    classification: "public",
  };
  const accessHeaders = await login("a".repeat(40));
  const denied = await fetch(`${baseUrl}/api/knowledge`, {
    method: "POST",
    headers: accessHeaders,
    body: JSON.stringify(doc),
  });
  assert.equal(denied.status, 403);
  const adminHeaders = await login("b".repeat(40));
  const ok = await fetch(`${baseUrl}/api/knowledge`, {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify(doc),
  });
  assert.equal(ok.status, 201);
  const delDenied = await fetch(`${baseUrl}/api/knowledge/extra`, {
    method: "DELETE",
    headers: accessHeaders,
  });
  assert.equal(delDenied.status, 403, "access-user não exclui doc do admin");
});
