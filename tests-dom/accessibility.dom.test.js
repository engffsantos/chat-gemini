// Acessibilidade com axe-core sobre a página real servida localmente,
// executada em jsdom. NÃO declara conformidade WCAG: jsdom não faz layout
// nem pintura, então contraste/layout/foco visual não são verificáveis aqui
// (o axe marca essas checagens como "incomplete"). Contraste dos pares
// críticos é conferido por cálculo a partir do CSS; a checagem completa de
// contraste roda no Playwright (e2e/), em navegador real no CI.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import axe from "axe-core";
import { startPage, sendMessage } from "./harness.js";

// "incomplete" esperados no jsdom (limitação da ferramenta, não da página):
// - color-contrast: sem pintura/canvas, axe não calcula contraste.
// - landmark-one-main / page-has-heading-one: axe não confirma visibilidade
//   sem layout (há <main> e <h1> únicos; asseverado manualmente abaixo).
// - label-content-name-mismatch: sem layout, axe não confirma o texto
//   visível do botão "Excluir" (aria-label começa pelo texto visível).
const KNOWN_INCOMPLETE = new Set([
  "color-contrast",
  "landmark-one-main",
  "page-has-heading-one",
  "label-content-name-mismatch",
]);

let page;
before(async () => {
  page = await startPage();
});
after(async () => {
  await page.close();
});

async function runAxe() {
  page.window.eval(axe.source);
  return page.window.axe.run(page.document, {
    runOnly: {
      type: "tag",
      values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"],
    },
  });
}

function assertAxeClean(results, label) {
  // Spread: arrays do axe vivem no realm do jsdom; deepStrictEqual exige
  // protótipos do realm do Node.
  assert.deepEqual(
    [...results.violations].map(
      (v) => `${v.id}: ${[...v.nodes].map((n) => [...n.target].join(" ")).join(", ")}`,
    ),
    [],
    `${label}: violações do axe`,
  );
  const unexpected = [...results.incomplete]
    .map((v) => v.id)
    .filter((id) => !KNOWN_INCOMPLETE.has(id));
  assert.deepEqual(unexpected, [], `${label}: incomplete novos (investigar, não ignorar)`);
  return results;
}

test("axe: página inicial sem violações detectáveis em jsdom", async () => {
  const results = assertAxeClean(await runAxe(), "inicial");
  assert.ok(results.passes.length >= 30, `passes do axe: ${results.passes.length}`);
});

test("axe: após resposta do fake (citação + feedback + lista) sem violações", async () => {
  await sendMessage(page, "Qual o preço do Item A?");
  assertAxeClean(await runAxe(), "após mensagem");
});

test("estrutura manual: landmarks, títulos, nomes acessíveis, skip link", () => {
  const { document } = page;
  assert.equal(document.querySelectorAll("main").length, 1, "um único <main>");
  assert.equal(document.querySelectorAll("h1").length, 1, "um único <h1>");
  const levels = [...document.querySelectorAll("h1,h2,h3")].map((h) => Number(h.tagName[1]));
  assert.equal(levels[0], 1, "primeiro título é h1");
  for (let i = 1; i < levels.length; i++)
    assert.ok(levels[i] <= levels[i - 1] + 1, `salto de título: ${levels.join(",")}`);

  for (const button of document.querySelectorAll("button")) {
    const name = (button.getAttribute("aria-label") ?? button.textContent).trim();
    assert.ok(name, `botão sem nome acessível: ${button.outerHTML.slice(0, 80)}`);
  }
  for (const input of document.querySelectorAll("input"))
    assert.ok(
      document.querySelector(`label[for="${input.id}"]`),
      `input #${input.id} sem <label> associado`,
    );
  const skip = document.querySelector(".skip-link");
  assert.ok(skip && document.querySelector(skip.getAttribute("href")), "skip link aponta p/ alvo");
  assert.equal(document.getElementById("chat").getAttribute("role"), "log");
});

function contrastRatio(fg, bg) {
  const luminance = (hex) => {
    const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const [r, g, b] = channels.map((c) =>
      c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
    );
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [hi, lo] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

test("contraste calculado do CSS: pares críticos >= 4.5:1 (jsdom não pinta)", () => {
  const css = fs.readFileSync(new URL("../public/styles.css", import.meta.url), "utf-8");
  const currentBg = css.match(
    /\.conversations button\[aria-current="true"\]\s*\{\s*background:\s*(#[0-9a-f]{6})/i,
  )?.[1];
  assert.ok(currentBg, "fundo da conversa atual declarado no CSS");
  // Regressão real: branco sobre #8b5cf6 era 4.23:1 para texto de 14px.
  assert.ok(
    contrastRatio("#ffffff", currentBg) >= 4.5,
    `conversa atual: branco sobre ${currentBg} = ${contrastRatio("#ffffff", currentBg).toFixed(2)}:1`,
  );
  assert.ok(contrastRatio("#ffffff", "#6d28d9") >= 4.5, "botão primário");
  assert.ok(contrastRatio("#ffffff", "#8c2b2b") >= 4.5, "botão perigo");
  assert.ok(contrastRatio("#c3cfe0", "#14142b") >= 4.5, "texto muted sobre fundo");
  assert.ok(contrastRatio("#ffd479", "#14142b") >= 4.5, "modo fake / foco sobre fundo");
  assert.match(css, /:focus-visible\s*\{[^}]*outline:/, "foco visível declarado");
  assert.match(css, /prefers-reduced-motion/, "movimento reduzido respeitado");
});
