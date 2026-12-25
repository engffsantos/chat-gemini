// R16 frontend: feedback capturado, token limpo, aria-live restaurado.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { startPage, sendMessage, waitFor } from "./harness.js";

let page;
before(async () => {
  page = await startPage();
});
after(async () => {
  assert.deepEqual(page.jsdomErrors, []);
  await page.close();
});

test("R16 feedback da resposta funciona e aria-live volta a polite com anúncio final", async () => {
  const { document } = page;
  await sendMessage(page, "Qual o preço do Item A?");
  assert.equal(document.getElementById("chat").getAttribute("aria-live"), "polite");
  assert.match(document.getElementById("action-status").textContent, /Resposta recebida/);
  const button = document.querySelector('[aria-label="Resposta útil"]');
  assert.ok(button, "botão de feedback presente");
  button.click();
  await waitFor(() => button.disabled, { label: "feedback registrado" });
  assert.equal(document.getElementById("error").hidden, true);
});

test("R16 token de login é limpo do campo após enviar", async () => {
  const { document } = page;
  const token = document.getElementById("token");
  token.value = "token-sintetico-de-teste";
  document
    .getElementById("login")
    .dispatchEvent(new page.window.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor(() => token.value === "", { label: "token limpo" });
  // Aguarda a resposta do login (400 no modo fake) para não fechar o
  // servidor com fetch em voo.
  await waitFor(() => document.getElementById("error").hidden === false, {
    label: "erro de login exibido",
  });
});
