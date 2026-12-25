import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import * as appModule from "../src/app.js";

const env = {
  APP_ACCESS_TOKEN: "a".repeat(40),
  APP_ADMIN_TOKEN: "b".repeat(40),
  VERCEL_PROJECT_PRODUCTION_URL: "chat-gemini-roan.vercel.app",
  VERCEL_URL: "candidate.vercel.app",
  // Inherited provider configuration must never activate real inference.
  LLM_PROVIDER: "gemini",
  ENABLE_REAL_PROVIDERS: "true",
  GEMINI_API_KEY: "synthetic",
  MAX_TOKENS_PER_DAY: "100",
};

test("Vercel discovers an exported HTTP handler", () => {
  assert.equal(typeof appModule.default, "function");
});

test("hosted app fails closed without distinct access and admin tokens", () => {
  assert.throws(() => appModule.createHostedApp({}), /APP_ACCESS_TOKEN/);
  assert.throws(
    () => appModule.createHostedApp({ ...env, APP_ADMIN_TOKEN: env.APP_ACCESS_TOKEN }),
    /diferente/,
  );
});

test("hosted app authorizes only explicit hostnames and requires login in fake mode", async (t) => {
  const app = appModule.createHostedApp(env);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const session = await fetch(`${base}/api/session`, {
    headers: { host: env.VERCEL_PROJECT_PRODUCTION_URL },
  });
  assert.equal(session.status, 200);
  assert.match(session.headers.get("set-cookie"), /; Secure/);
  const data = await session.json();
  assert.equal(data.provider, "fake");
  assert.equal(data.authRequired, true);
  assert.equal(data.authenticated, false);
  assert.deepEqual(data.principal.roles, []);
  const statusForHost = (host) =>
    new Promise((resolve, reject) => {
      const request = http.get(`${base}/health`, { headers: { host } }, (response) => {
        response.resume();
        resolve(response.statusCode);
      });
      request.on("error", reject);
    });
  assert.equal(await statusForHost(env.VERCEL_PROJECT_PRODUCTION_URL), 200);
  assert.equal(await statusForHost("other.invalid"), 403);
});

test("default export serves actual HTTP requests without starting its own listener", async (t) => {
  const previous = {};
  for (const [key, value] of Object.entries(env)) {
    previous[key] = process.env[key];
    process.env[key] = value;
  }
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const server = http.createServer(appModule.default);
  server.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(`${base}/health`)).status, 200);
  assert.equal((await fetch(`${base}/ready`)).status, 200);
  const page = await fetch(base);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /<html/i);
});
