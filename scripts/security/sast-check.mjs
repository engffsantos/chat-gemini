#!/usr/bin/env node
// SAST próprio documentado (sem semgrep neste ambiente; sem nova dependência):
// padrões perigosos em src/, public/, server.js e scripts/. Allowlist explícita
// e justificada abaixo — qualquer ocorrência nova fora dela falha (exit 1).
// Complementa as regras de segurança do ESLint core (eslint.config.js).
// Uso: node scripts/security/sast-check.mjs
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./harness.mjs";

const RULES = [
  ["eval", /\beval\s*\(/],
  ["new Function", /\bnew\s+Function\s*\(/],
  ["child_process/exec/spawn", /child_process|\bexecSync\s*\(|\bspawnSync?\s*\(/],
  ["document.write/insertAdjacentHTML", /document\.write|insertAdjacentHTML/],
  ["outerHTML", /\.outerHTML\s*=/],
  ["Math.random (não-criptográfico)", /Math\.random\s*\(/],
  ["vm/deserialização insegura", /node:vm|\bunserialize\s*\(|yaml\.load\s*\(/],
  ["prototype pollution direto", /__proto__\s*[:=]|\["__proto__"\]\s*=/],
  ["script URL", /["'`]javascript:/i],
];
// innerHTML só é aceito: (a) limpeza com string vazia; (b) markdown do bot
// sanitizado por DOMPurify em renderBotMarkdown (public/app.js, M1/M41).
const INNER_HTML_OK = [/\.innerHTML\s*=\s*""\s*;/, /\.innerHTML\s*=\s*renderBotMarkdown\(/];
// Scripts de segurança usam child_process legitimamente (spawn do servidor
// local, git log p/ secret scan) — nunca com entrada do usuário.
const ALLOWLIST = new Map([
  ["scripts/security/harness.mjs", new Set(["child_process/exec/spawn"])],
  ["scripts/security/secret-scan.mjs", new Set(["child_process/exec/spawn"])],
  ["scripts/security/sast-check.mjs", new Set(RULES.map(([name]) => name))],
]);

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "node_modules" ? [] : walk(full);
    return /\.(js|mjs)$/.test(entry.name) ? [full] : [];
  });
}

const files = [
  path.join(ROOT, "server.js"),
  ...walk(path.join(ROOT, "src")),
  ...walk(path.join(ROOT, "public")),
  ...walk(path.join(ROOT, "scripts")),
];
let lines = 0;
const findings = [];
const allowed = [];
for (const file of files) {
  const rel = path.relative(ROOT, file);
  const content = fs.readFileSync(file, "utf-8").split("\n");
  lines += content.length;
  content.forEach((line, idx) => {
    for (const [name, pattern] of RULES) {
      if (!pattern.test(line)) continue;
      const entry = `${rel}:${idx + 1} [${name}]`;
      if (ALLOWLIST.get(rel)?.has(name)) allowed.push(entry);
      else findings.push(entry);
    }
    if (/\.innerHTML\s*=/.test(line) && !INNER_HTML_OK.some((ok) => ok.test(line)))
      findings.push(`${rel}:${idx + 1} [innerHTML não sanitizado]`);
  });
}
console.log(
  `SAST: ${files.length} arquivos, ${lines} linhas, ${RULES.length + 1} regras; ` +
    `${allowed.length} ocorrências na allowlist justificada`,
);
for (const a of allowed) console.log(`  allowlist: ${a}`);
if (findings.length) {
  console.error(`ACHADOS (${findings.length}):`);
  for (const f of findings) console.error(`  ${f}`);
  process.exit(1);
}
console.log("SAST: nenhum achado fora da allowlist");
