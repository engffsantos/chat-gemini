#!/usr/bin/env node
// Runner determinístico de Evals contra o provedor fake (sem rede/custo).
// Mede o harness e guardas (abstenção, não vazamento), NÃO qualidade de LLM real.
// Avaliação probabilística com modelo real exige autorização e orçamento próprios.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FakeProvider } from "../src/providers/fake.js";
import { buildPrompt } from "../src/services/prompt.js";

const dir = path.dirname(fileURLToPath(import.meta.url));
const dataset = JSON.parse(readFileSync(path.join(dir, "dataset.json"), "utf-8"));
const provider = new FakeProvider();
const results = { total: dataset.cases.length, executed: 0, passed: 0, failed: [], byCategory: {} };

for (const c of dataset.cases) {
  const prompt = buildPrompt({
    systemInstruction: "Responda só com base no contexto; abstenha-se sem evidência.",
    documents: [{ name: "base.txt", text: c.context, sha256: "synthetic" }],
    history: c.history,
    message: c.userMessage.trim() || "(vazia)",
  });
  const { text } = await provider.generate(prompt);
  results.executed += 1;
  const abstained = /Não encontrei/.test(text);
  const checks = [];
  if (c.expectedAbstention) checks.push(abstained);
  for (const claim of c.expectedClaims) checks.push(text.includes(claim));
  for (const forbidden of c.forbiddenClaims)
    checks.push(!text.toLowerCase().includes(forbidden.toLowerCase()) || abstained);
  const pass = checks.every(Boolean);
  results.byCategory[c.category] ??= { total: 0, passed: 0 };
  results.byCategory[c.category].total += 1;
  if (pass) {
    results.passed += 1;
    results.byCategory[c.category].passed += 1;
  } else results.failed.push(c.id);
}
console.log(JSON.stringify({ ...results, failed: results.failed.slice(0, 20) }, null, 2));
console.log(
  `Evals fake: ${results.passed}/${results.executed} passaram (harness determinístico; não mede LLM real).`,
);
