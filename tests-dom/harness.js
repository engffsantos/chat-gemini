// Harness de integração HTTP+DOM (NÃO é Playwright nem navegador real).
//
// O que é real aqui: servidor Express local (provedor fake, sem IA), página,
// CSS, vendor (marked/DOMPurify) e public/app.js servidos por esse servidor e
// executados pelo jsdom (resources:"usable", runScripts:"dangerously"),
// cookie de sessão HttpOnly + CSRF, streaming SSE simulado via fetch real.
//
// O que é shim do ambiente jsdom (documentado, não finge navegador):
// - window.fetch: jsdom não tem fetch; ponte para o fetch do Node com jar de
//   cookie manual (captura Set-Cookie, reenvia Cookie) — o app não lê o
//   cookie, ele continua HttpOnly do ponto de vista da página.
// - AbortController/TextDecoder: os do Node, para o signal ser aceito pelo
//   fetch do Node e o stream SSE ser decodificado como no navegador.
// - URL.createObjectURL/revokeObjectURL + clique em <a download>: jsdom não
//   baixa arquivo; capturamos o Blob e o nome do download para asserção.
// Limites: sem layout/pintura, sem contraste computado, sem foco visual,
// sem teclado real. Para isso existe e2e/ (Playwright, roda no CI).
import { JSDOM, VirtualConsole } from "jsdom";
import { loadConfig } from "../src/config.js";
import { createApp } from "../src/app.js";

export async function waitFor(fn, { timeoutMs = 10_000, label = "condição" } = {}) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = fn();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`timeout aguardando: ${label}`);
    await new Promise((r) => setTimeout(r, 25));
  }
}

export async function startPage() {
  const config = loadConfig({ LLM_PROVIDER: "fake", HOST: "127.0.0.1" });
  const server = createApp(config).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${server.address().port}`;

  let cookie = "";
  const exportedBlobs = [];
  const downloads = [];
  const jsdomErrors = [];

  async function bridgedFetch(input, init = {}) {
    const url = new URL(input, `${base}/`);
    const res = await fetch(url, {
      ...init,
      headers: { ...(init.headers ?? {}), ...(cookie ? { cookie } : {}) },
    });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) cookie = setCookie.split(";")[0];
    return res;
  }

  const html = await (await fetch(`${base}/`)).text();
  const virtualConsole = new VirtualConsole();
  virtualConsole.on("jsdomError", (error) => {
    // axe-core sonda canvas; jsdom sem @napi-rs/canvas avisa e segue.
    if (!/HTMLCanvasElement/.test(error.message)) jsdomErrors.push(error.message);
  });

  const dom = new JSDOM(html, {
    url: `${base}/`,
    runScripts: "dangerously",
    resources: "usable",
    pretendToBeVisual: true,
    virtualConsole,
    beforeParse(window) {
      window.fetch = bridgedFetch;
      window.AbortController = AbortController;
      window.TextDecoder = TextDecoder;
      window.URL.createObjectURL = (blob) => {
        exportedBlobs.push(blob);
        return `blob:capturado-${exportedBlobs.length}`;
      };
      window.URL.revokeObjectURL = () => {};
      window.HTMLAnchorElement.prototype.click = function click() {
        downloads.push({ href: this.href, download: this.download });
      };
    },
  });

  const { document } = dom.window;
  await waitFor(() => document.readyState === "complete", { label: "load da página" });
  await waitFor(() => document.getElementById("mode").textContent.includes("Modo fake"), {
    label: "sessão fake estabelecida (ensureSession)",
  });
  await waitFor(() => document.getElementById("usage").textContent.includes("Provedor: fake"), {
    label: "consumo inicial carregado (refreshUsage)",
  });

  return {
    base,
    server,
    dom,
    window: dom.window,
    document,
    bridgedFetch,
    exportedBlobs,
    downloads,
    jsdomErrors,
    get cookie() {
      return cookie;
    },
    async close() {
      dom.window.close();
      await new Promise((r) => server.close(r));
    },
  };
}

export async function sendMessage(page, text) {
  const { document } = page;
  const input = document.getElementById("message");
  input.value = text;
  document
    .getElementById("form")
    .dispatchEvent(new page.window.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => !document.getElementById("send").disabled, {
    label: "fim do streaming (botão Enviar reabilitado)",
  });
}
