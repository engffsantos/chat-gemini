import test from "node:test";
import assert from "node:assert/strict";
import { startPage, sendMessage, waitFor } from "./harness.js";

test("sessão perdida limpa conversa antiga e permite reenviar pergunta", async (t) => {
  const page = await startPage();
  t.after(() => page.close());
  await sendMessage(page, "Qual o preço do Item A?");
  await waitFor(() => page.document.querySelector("#conversations [aria-current='true']"));
  const session = await (await page.bridgedFetch("/api/session")).json();
  // Expira a sessão do lado servidor sem avisar a UI.
  const expired = await page.bridgedFetch("/api/logout", {
    method: "POST",
    headers: { "x-csrf-token": session.csrfToken },
  });
  assert.equal(expired.status, 200);
  await sendMessage(page, "Qual o preço do Item B?");
  assert.match(page.document.getElementById("chat").textContent, /Sessão renovada/);
  assert.doesNotMatch(page.document.getElementById("chat").textContent, /Item A/);
  assert.equal(page.document.getElementById("message").value, "Qual o preço do Item B?");
  assert.equal(page.document.querySelectorAll("#conversations > li").length, 0);
  await sendMessage(page, "Qual o preço do Item B?");
  assert.doesNotMatch(page.document.getElementById("chat").textContent, /Conversa não encontrada/);
  await waitFor(() => page.document.querySelector("#conversations [aria-current='true']"));
});
