// Fluxos reais do usuário contra servidor local real (fake), via jsdom.
// Não é Playwright: ver tests-dom/harness.js e docs/e2e-acessibilidade.md.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { startPage, sendMessage, waitFor } from "./harness.js";

let page;
before(async () => {
  page = await startPage();
});
after(async () => {
  assert.deepEqual(page.jsdomErrors, [], "erros inesperados do jsdom durante os fluxos");
  await page.close();
});

test("carrega a página: título, h1 primeiro, modo fake, consumo, estado vazio", () => {
  const { document } = page;
  assert.match(document.title, /Chat-Gemini/);
  assert.equal(document.documentElement.lang, "pt-BR");
  const headings = [...document.querySelectorAll("h1,h2,h3")].map((h) => h.tagName);
  assert.equal(headings[0], "H1", `primeiro título deve ser h1, veio: ${headings.join(",")}`);
  assert.equal(document.querySelectorAll("h1").length, 1);
  assert.match(document.getElementById("mode").textContent, /Modo fake local/);
  assert.match(document.getElementById("usage").textContent, /Provedor: fake/);
  assert.ok(document.getElementById("chat-empty"), "estado vazio do chat");
  assert.equal(document.getElementById("login").hidden, true, "sem token: login oculto");
  assert.equal(document.getElementById("send").disabled, false);
  assert.match(page.cookie, /^cg_session=/, "sessão criada via cookie");
});

test("envia mensagem ao fake e recebe resposta com citação consultada", async () => {
  const { document } = page;
  await sendMessage(page, "Qual o preço do Item A?");
  const chat = document.getElementById("chat");
  assert.match(chat.textContent, /Você/);
  assert.match(chat.textContent, /Qual o preço do Item A\?/);
  assert.match(chat.textContent, /10 unidades monetárias fictícias/);
  assert.match(chat.textContent, /Fonte consultada: base\.txt/);
  assert.equal(document.getElementById("message").value, "", "input limpo após enviar");
  assert.equal(document.getElementById("loading").hidden, true);
  assert.equal(document.getElementById("error").hidden, true);
  // Feedback da resposta e lista de conversas atualizadas
  assert.ok(chat.querySelector('[aria-label="Resposta útil"]'), "botão de feedback útil");
  await waitFor(() => document.querySelector("#conversations [aria-current='true']"), {
    label: "conversa atual na lista",
  });
  assert.match(document.getElementById("conversations").textContent, /Qual o preço do Item A\?/);
  assert.equal(document.getElementById("conversations-empty").hidden, true);
  await waitFor(() => /Chamadas: 1/.test(document.getElementById("usage").textContent), {
    label: "consumo atualizado",
  });
});

test("nova conversa limpa o chat e reabrir a anterior restaura mensagens", async () => {
  const { document } = page;
  document.getElementById("new-conversation").click();
  await waitFor(() => document.getElementById("action-status").textContent.includes("Nova"), {
    label: "anúncio de nova conversa",
  });
  assert.match(document.getElementById("chat").textContent, /Nenhuma mensagem ainda/);
  await waitFor(() => document.querySelectorAll("#conversations > li").length === 2, {
    label: "duas conversas na lista",
  });
  const previous = [...document.querySelectorAll("#conversations button")].find((b) =>
    b.textContent.includes("Qual o preço do Item A?"),
  );
  assert.ok(previous, "botão da conversa anterior");
  previous.click();
  await waitFor(() => document.getElementById("chat").textContent.includes("10 unidades"), {
    label: "mensagens restauradas ao reabrir",
  });
});

test("exportar gera JSON com as conversas da sessão", async () => {
  const { document } = page;
  document.getElementById("export").click();
  await waitFor(() => page.exportedBlobs.length === 1, { label: "blob de exportação" });
  assert.equal(page.downloads.at(-1).download, "chat-gemini-export.json");
  const data = JSON.parse(await page.exportedBlobs[0].text());
  const serialized = JSON.stringify(data);
  assert.match(serialized, /Qual o preço do Item A\?/);
  assert.match(serialized, /10 unidades/);
  await waitFor(() => document.getElementById("action-status").textContent.includes("Exportação"), {
    label: "anúncio da exportação",
  });
});

test("CSRF: escrita sem token ou com token errado é 403; sem sessão é 401", async () => {
  const wrong = await page.bridgedFetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-csrf-token": "token-errado" },
    body: JSON.stringify({ message: "oi" }),
  });
  assert.equal(wrong.status, 403);
  assert.equal((await wrong.json()).code, "CSRF");

  const missing = await page.bridgedFetch("/api/my-data", { method: "DELETE" });
  assert.equal(missing.status, 403);
  assert.equal((await missing.json()).code, "CSRF");

  const noSession = await fetch(`${page.base}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-csrf-token": "x" },
    body: JSON.stringify({ message: "oi" }),
  });
  assert.equal(noSession.status, 401);
});

test("apagar dados esvazia conversas e exportação seguinte vem vazia", async () => {
  const { document } = page;
  document.getElementById("delete-data").click();
  await waitFor(() => document.getElementById("chat").textContent.includes("foram excluídos"), {
    label: "confirmação de exclusão no chat",
  });
  await waitFor(() => document.querySelectorAll("#conversations > li").length === 0, {
    label: "lista de conversas vazia",
  });
  assert.equal(document.getElementById("conversations-empty").hidden, false);
  await waitFor(() => /Suas conversas: 0/.test(document.getElementById("usage").textContent), {
    label: "consumo zerado",
  });

  document.getElementById("export").click();
  await waitFor(() => page.exportedBlobs.length === 2, { label: "segunda exportação" });
  const data = JSON.parse(await page.exportedBlobs[1].text());
  assert.ok(!JSON.stringify(data).includes("Item A"), "exportação pós-exclusão sem conteúdo");
});

test("limpar histórico após nova mensagem volta ao estado limpo", async () => {
  const { document } = page;
  await sendMessage(page, "Qual o horário de atendimento?");
  assert.match(document.getElementById("chat").textContent, /segunda a sexta/);
  document.getElementById("reset").click();
  await waitFor(() => document.getElementById("chat").textContent.includes("Histórico limpo"), {
    label: "histórico limpo",
  });
  await waitFor(() => document.querySelectorAll("#conversations > li").length === 0, {
    label: "conversas removidas no reset",
  });
});
