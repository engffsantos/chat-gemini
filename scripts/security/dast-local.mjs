#!/usr/bin/env node
// DAST local (Frente B): exercita o servidor real em loopback com fake.
// Uso: node scripts/security/dast-local.mjs  (exit 1 se algum check falhar)
import { Checks, chat, newSession, rawRequest, startServer, stopServer } from "./harness.mjs";

const checks = new Checks("DAST local");
const noStack = (body) => !/node_modules|\bat Object\.|\bat async\b|Error:.*\n\s+at/.test(body);

let srv = await startServer();
try {
  const { base, port } = srv;

  // Headers de segurança na página e na API
  const home = await fetch(`${base}/`);
  const h = home.headers;
  checks.check("GET / 200", home.status === 200, `status=${home.status}`);
  checks.check(
    "CSP restritiva",
    (h.get("content-security-policy") ?? "").includes("default-src 'self'") &&
      (h.get("content-security-policy") ?? "").includes("frame-ancestors 'none'"),
    h.get("content-security-policy") ?? "ausente",
  );
  checks.check("X-Content-Type-Options nosniff", h.get("x-content-type-options") === "nosniff");
  checks.check("X-Frame-Options DENY", h.get("x-frame-options") === "DENY");
  checks.check("Referrer-Policy no-referrer", h.get("referrer-policy") === "no-referrer");
  checks.check(
    "Permissions-Policy presente",
    Boolean(h.get("permissions-policy")),
    h.get("permissions-policy") ?? "ausente",
  );
  checks.check("sem X-Powered-By", !h.get("x-powered-by"));
  checks.check(
    "Cache-Control no-store na página",
    (h.get("cache-control") ?? "").includes("no-store"),
    h.get("cache-control") ?? "ausente",
  );
  const appJs = await fetch(`${base}/app.js`);
  checks.check(
    "Cache-Control no-store em estático",
    (appJs.headers.get("cache-control") ?? "").includes("no-store"),
    appJs.headers.get("cache-control") ?? "ausente",
  );
  const vendor = await fetch(`${base}/vendor/marked/marked.umd.js`);
  checks.check(
    "vendor servido com nosniff",
    vendor.status === 200 && vendor.headers.get("x-content-type-options") === "nosniff",
    `status=${vendor.status}`,
  );

  // Health/ready e métodos indevidos
  for (const p of ["/health", "/ready"]) {
    const res = await fetch(`${base}${p}`);
    checks.check(`GET ${p} 200`, res.status === 200, `status=${res.status}`);
  }
  for (const [method, p] of [
    ["POST", "/health"],
    ["PUT", "/api/chat"],
    ["DELETE", "/api/chat"],
    ["PATCH", "/api/session"],
    ["TRACE", "/"],
    ["OPTIONS", "/api/chat"],
  ]) {
    const res = await rawRequest(port, { method, path: p, headers: { host: `127.0.0.1:${port}` } });
    checks.check(
      `${method} ${p} recusado (4xx, sem stack)`,
      res.status >= 400 && res.status < 500 && noStack(res.body),
      `status=${res.status}`,
    );
  }

  // Sessão/cookie/CSRF/Origin/Host
  const session = await newSession(base);
  const setCookie = session.headers.get("set-cookie") ?? "";
  checks.check(
    "cookie HttpOnly+SameSite=Lax",
    /HttpOnly/i.test(setCookie) && /SameSite=Lax/i.test(setCookie),
    setCookie.replace(/cg_session=[^;]+/, "cg_session=<redigido>"),
  );
  const noSession = await rawRequest(port, {
    method: "POST",
    path: "/api/chat",
    headers: { host: `127.0.0.1:${port}`, "content-type": "application/json" },
    body: JSON.stringify({ message: "preço do Item A" }),
  });
  checks.check("chat sem sessão 401", noSession.status === 401, `status=${noSession.status}`);
  for (const [label, csrf] of [
    ["ausente", undefined],
    ["forjado", "token-forjado"],
  ]) {
    const res = await fetch(`${base}/api/chat`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: session.cookie,
        ...(csrf ? { "x-csrf-token": csrf } : {}),
      },
      body: JSON.stringify({ message: "preço do Item A" }),
    });
    checks.check(`CSRF ${label} 403`, res.status === 403, `status=${res.status}`);
  }
  const evilOrigin = await rawRequest(port, {
    method: "POST",
    path: "/api/chat",
    headers: {
      host: `127.0.0.1:${port}`,
      origin: "http://evil.example",
      "content-type": "application/json",
      cookie: session.cookie,
      "x-csrf-token": session.csrfToken,
    },
    body: JSON.stringify({ message: "preço do Item A" }),
  });
  checks.check("Origin externa 403", evilOrigin.status === 403, `status=${evilOrigin.status}`);
  const evilHost = await rawRequest(port, {
    path: "/health",
    headers: { host: "evil.example" },
  });
  checks.check("Host fora da allowlist 403", evilHost.status === 403, `status=${evilHost.status}`);

  // Payloads: grande, mensagem longa, JSON inválido, campos extras
  const big = await fetch(`${base}/api/chat`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie: session.cookie,
      "x-csrf-token": session.csrfToken,
    },
    body: JSON.stringify({ message: "x".repeat(300_000) }),
  });
  checks.check("corpo >256kb 413", big.status === 413, `status=${big.status}`);
  const longMsg = await chat(base, session, "x".repeat(4001));
  checks.check("mensagem >4000 chars 413", longMsg.status === 413, `status=${longMsg.status}`);
  const badJson = await rawRequest(port, {
    method: "POST",
    path: "/api/chat",
    headers: {
      host: `127.0.0.1:${port}`,
      "content-type": "application/json",
      cookie: session.cookie,
      "x-csrf-token": session.csrfToken,
    },
    body: "{invalido",
  });
  checks.check(
    "JSON inválido 400 sem stack",
    badJson.status === 400 && noStack(badJson.body),
    `status=${badJson.status}`,
  );
  const extraField = await chat(base, session, "preço do Item A", { admin: true });
  checks.check(
    "campo extra recusado 400",
    extraField.status === 400,
    `status=${extraField.status}`,
  );

  // XSS refletido/armazenado via fake: resposta é JSON (nosniff), título da
  // conversa guarda o texto mas a UI usa textContent (ver SAST); aqui medimos
  // que nada volta como HTML executável.
  const payload = `<script>alert(1)</script><img src=x onerror=alert(2)> preço Item A`;
  const xssChat = await chat(base, session, payload);
  checks.check(
    "XSS no chat: resposta JSON sem eco HTML",
    xssChat.status === 200 && !String(xssChat.data.answer ?? "").includes("<script>"),
    `status=${xssChat.status} answer=${JSON.stringify(xssChat.data.answer ?? "").slice(0, 80)}`,
  );
  const listRes = await fetch(`${base}/api/conversations`, {
    headers: { cookie: session.cookie },
  });
  const listBody = await listRes.text();
  checks.check(
    "XSS armazenado volta só como JSON+nosniff",
    (listRes.headers.get("content-type") ?? "").includes("application/json") &&
      listRes.headers.get("x-content-type-options") === "nosniff" &&
      noStack(listBody),
    `content-type=${listRes.headers.get("content-type")}`,
  );

  // Path traversal / arquivos sensíveis
  for (const p of [
    "/../package.json",
    "/%2e%2e%2fpackage.json",
    "/..%2f.env",
    "/.env",
    "/.git/config",
    "/src/app.js",
    "/vendor/%2e%2e/%2e%2e/package.json",
    "/%2e%2e%5cpackage.json",
  ]) {
    const res = await rawRequest(port, { path: p, headers: { host: `127.0.0.1:${port}` } });
    const leaked = /"name":\s*"chat-gemini|GEMINI_API_KEY|\[core\]/.test(res.body);
    checks.check(
      `traversal ${p} sem vazamento`,
      !leaked && res.status !== 200,
      `status=${res.status}`,
    );
  }

  // Erro interno/404 sem stack nem caminho do servidor
  const notFound = await fetch(`${base}/rota-inexistente`);
  const nfBody = await notFound.text();
  checks.check(
    "404 JSON sem stack/caminho",
    notFound.status === 404 && noStack(nfBody) && !nfBody.includes(process.cwd()),
    `status=${notFound.status}`,
  );
} finally {
  await stopServer(srv.child);
}

// Rate limit por sessão em instância dedicada (limite baixo, rajada curta)
srv = await startServer({ RATE_LIMIT_PER_MINUTE: "5" });
try {
  const session = await newSession(srv.base);
  const statuses = [];
  for (let i = 0; i < 8; i++)
    statuses.push((await chat(srv.base, session, "preço do Item A")).status);
  checks.check(
    "rate limit de sessão: 429 após limite",
    statuses.slice(0, 5).every((s) => s === 200) && statuses.slice(5).every((s) => s === 429),
    `statuses=${statuses.join(",")}`,
  );
} finally {
  await stopServer(srv.child);
}

process.exit(checks.summary() ? 0 : 1);
