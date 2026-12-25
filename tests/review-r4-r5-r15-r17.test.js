import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { loadConfig } from "../src/config.js";
import { createApp } from "../src/app.js";

async function start(overrides = {}) {
  const config = { ...loadConfig({ LLM_PROVIDER: "fake" }), ...overrides };
  const app = createApp(config);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  return { app, server, base: `http://127.0.0.1:${server.address().port}` };
}
const raw = (port, { path = "/health", method = "GET", headers = {} } = {}) =>
  new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, path, method, headers }, (res) => {
      let body = "";
      res.on("data", (c) => (body += c));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on("error", reject);
    req.end();
  });

test("R4 cookie inválido repetido não contorna rate limit de criação de sessão", async (t) => {
  const { server, base } = await start();
  t.after(() => server.close());
  let last;
  for (let i = 0; i < 61; i++)
    last = await fetch(`${base}/api/session`, {
      headers: { cookie: `cg_session=invalido-${i}` },
    });
  assert.equal(last.status, 429);
});

test("R4 sessão válida repetida não é limitada nem recriada", async (t) => {
  const { server, base } = await start();
  t.after(() => server.close());
  const first = await fetch(`${base}/api/session`);
  const cookie = first.headers.get("set-cookie").split(";")[0];
  for (let i = 0; i < 70; i++) {
    const res = await fetch(`${base}/api/session`, { headers: { cookie } });
    assert.equal(res.status, 200);
  }
});

test("R15 Host IPv6 [::1]:porta é aceito; Host estranho rejeitado; ALLOWED_HOSTS caixa-insensível", async (t) => {
  const { server } = await start({ allowedHosts: ["Exemplo.LOCAL"] });
  t.after(() => server.close());
  const port = server.address().port;
  assert.equal((await raw(port, { headers: { host: "[::1]:3000" } })).status, 200);
  assert.equal((await raw(port, { headers: { host: "exemplo.local:3000" } })).status, 200);
  assert.equal((await raw(port, { headers: { host: "evil.example:3000" } })).status, 403);
});

test("R15 Origin cross-site em DELETE é rejeitado", async (t) => {
  const { server, base } = await start();
  t.after(() => server.close());
  const sres = await fetch(`${base}/api/session`);
  const { csrfToken } = await sres.json();
  const cookie = sres.headers.get("set-cookie").split(";")[0];
  const res = await fetch(`${base}/api/my-data`, {
    method: "DELETE",
    headers: { cookie, "x-csrf-token": csrfToken, origin: "http://evil.example" },
  });
  assert.equal(res.status, 403);
  assert.equal((await res.json()).code, "ORIGIN_NOT_ALLOWED");
});

test("R17 cookie renova em atividade e logout limpa com Secure quando configurado", async (t) => {
  const { server, base } = await start({ cookieSecure: true });
  t.after(() => server.close());
  const sres = await fetch(`${base}/api/session`);
  const { csrfToken } = await sres.json();
  const cookie = sres.headers.get("set-cookie").split(";")[0];
  const act = await fetch(`${base}/api/conversations`, { headers: { cookie } });
  assert.match(act.headers.get("set-cookie") ?? "", /cg_session=.*Max-Age=\d+/);
  assert.match(act.headers.get("set-cookie") ?? "", /Secure/);
  const out = await fetch(`${base}/api/logout`, {
    method: "POST",
    headers: { cookie, "x-csrf-token": csrfToken },
  });
  assert.match(out.headers.get("set-cookie") ?? "", /Max-Age=0/);
  assert.match(out.headers.get("set-cookie") ?? "", /Secure/);
});
