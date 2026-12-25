// E2E em navegador real (Playwright/Chromium) contra o servidor local com
// provedor fake. Espelha tests-dom/ (jsdom) e acrescenta o que só navegador
// real verifica: download, teclado/foco, layout responsivo e contraste
// computado pelo axe-core. Não declara conformidade WCAG.
import { test, expect } from "@playwright/test";
import fs from "node:fs";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#mode")).toContainText("Modo fake local");
});

async function ask(page, question, expected) {
  await page.getByLabel("Sua pergunta").fill(question);
  await page.getByRole("button", { name: "Enviar" }).click();
  await expect(page.locator("#chat")).toContainText(expected);
  await expect(page.getByRole("button", { name: "Enviar" })).toBeEnabled();
}

test("envia pergunta ao fake e recebe resposta com citação", async ({ page }) => {
  await expect(page.getByRole("heading", { level: 1, name: "Chat-Gemini" })).toBeVisible();
  await ask(page, "Qual o preço do Item A?", "10 unidades monetárias fictícias");
  await expect(page.locator("#chat")).toContainText("Fonte consultada: base.txt");
  await expect(page.locator('#conversations [aria-current="true"]')).toContainText(
    "Qual o preço do Item A?",
  );
  await expect(page.locator("#usage")).toContainText("Provedor: fake");
});

test("nova conversa e reabrir a anterior", async ({ page }) => {
  await ask(page, "Qual o preço do Item A?", "10 unidades");
  await page.getByRole("button", { name: "Nova conversa" }).click();
  await expect(page.locator("#chat")).toContainText("Nenhuma mensagem ainda");
  await page
    .locator("#conversations button", { hasText: "Qual o preço do Item A?" })
    .first()
    .click();
  await expect(page.locator("#chat")).toContainText("10 unidades");
});

test("exportar baixa JSON e apagar dados esvazia a sessão", async ({ page }) => {
  await ask(page, "Qual o preço do Item A?", "10 unidades");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Exportar minhas conversas" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("chat-gemini-export.json");
  const exported = JSON.parse(fs.readFileSync(await download.path(), "utf-8"));
  expect(JSON.stringify(exported)).toContain("Qual o preço do Item A?");

  await page.getByRole("button", { name: "Excluir meus dados" }).click();
  await expect(page.locator("#chat")).toContainText("foram excluídos");
  await expect(page.locator("#conversations > li")).toHaveCount(0);
  await expect(page.locator("#conversations-empty")).toBeVisible();
});

test("CSRF: escrita com token errado é rejeitada (403)", async ({ page }) => {
  const status = await page.evaluate(async () => {
    const res = await fetch("/api/chat", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "x-csrf-token": "token-errado" },
      body: JSON.stringify({ message: "oi" }),
    });
    return res.status;
  });
  expect(status).toBe(403);
});

test("teclado: skip link é o primeiro foco e leva ao campo de pergunta", async ({ page }) => {
  await page.keyboard.press("Tab");
  await expect(page.locator(".skip-link")).toBeFocused();
  await expect(page.locator(".skip-link")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Sua pergunta")).toBeFocused();
});

test("mobile: chat aparece antes da barra lateral", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const formBox = await page.locator("#form").boundingBox();
  const sidebarBox = await page.locator(".sidebar").boundingBox();
  expect(formBox.y).toBeLessThan(sidebarBox.y);
});

test("axe-core em navegador real: sem violações WCAG A/AA detectáveis", async ({ page }) => {
  await ask(page, "Qual o preço do Item A?", "10 unidades");
  // The app must keep blocking page-injected inline scripts under its CSP.
  await expect(page.addScriptTag({ content: "window.__d10InlineProbe = true" })).rejects.toThrow(
    /Content Security Policy/i,
  );
  expect(await page.evaluate(() => window.__d10InlineProbe)).toBeUndefined();
  // Evaluate the local axe bundle via the test driver only; no app CSP changes.
  await page.evaluate(fs.readFileSync("node_modules/axe-core/axe.min.js", "utf8"));
  const violations = await page.evaluate(async () => {
    const results = await window.axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
    });
    return results.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => n.target.join(" ")),
    }));
  });
  expect(violations).toEqual([]);
});

test("sessão perdida: descarta a conversa anterior e restaura a pergunta para reenvio", async ({
  page,
}) => {
  await ask(page, "Qual o preço do Item A?", "10 unidades");
  await expect(page.locator('#conversations [aria-current="true"]')).toBeVisible();
  await page.context().clearCookies();
  await ask(page, "Qual o preço do Item B?", "Sessão renovada");
  await expect(page.locator("#chat")).not.toContainText("Item A");
  await expect(page.getByLabel("Sua pergunta")).toHaveValue("Qual o preço do Item B?");
  await expect(page.locator("#conversations > li")).toHaveCount(0);
  await page.getByRole("button", { name: "Enviar" }).click();
  await expect(page.locator('#conversations [aria-current="true"]')).toContainText(
    "Qual o preço do Item B?",
  );
  await expect(page.locator("#chat")).not.toContainText("Conversa não encontrada");
});
