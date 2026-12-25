#!/usr/bin/env node
// Secret scanning próprio (sem gitleaks/trufflehog neste ambiente):
// árvore versionada (git ls-files) + histórico completo (git log -p --all).
// Reporta só tipo e localização — nunca o valor encontrado.
// Falsos positivos conhecidos: padrões de detecção em src/services/policy.js
// e chaves sintéticas montadas por concatenação nos testes (não casam aqui
// porque exigimos o formato completo contíguo).
// Uso: node scripts/security/secret-scan.mjs
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./harness.mjs";

const PATTERNS = [
  ["aws_access_key", /\bAKIA[0-9A-Z]{16}\b/],
  ["google_api_key", /\bAIza[0-9A-Za-z_-]{35}\b/],
  ["github_token", /\b(?:ghp|gho|ghu|ghs|ghr)_[0-9A-Za-z]{36,}\b/],
  ["github_pat", /\bgithub_pat_[0-9A-Za-z_]{50,}\b/],
  ["openai_key", /\bsk-(?:ant-|proj-)?[0-9A-Za-z_-]{32,}\b/],
  ["gitlab_token", /\bglpat-[0-9A-Za-z_-]{20,}\b/],
  ["slack_token", /\bxox[baprs]-[0-9A-Za-z-]{20,}\b/],
  ["private_key_pem", /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----[\s\S]{100,}/],
  ["jwt", /\beyJ[0-9A-Za-z_-]{20,}\.[0-9A-Za-z_-]{20,}\.[0-9A-Za-z_-]{20,}\b/],
];
const git = (args) =>
  execFileSync("git", args, { cwd: ROOT, encoding: "utf-8", maxBuffer: 64 * 1024 * 1024 });
// Allowlist por hash (valor nunca gravado): chave AWS de EXEMPLO sintética
// que já esteve literal numa fixture de teste (histórico imutável nesta
// missão; na árvore atual ela é montada por concatenação).
const KNOWN_SYNTHETIC_SHA256 = new Set([
  "1a5d44a2dca19669d72edf4c4f1c27c4c1ca4b4408fbb17f6ce4ad452d78ddb3",
]);
const isSynthetic = (value) =>
  KNOWN_SYNTHETIC_SHA256.has(crypto.createHash("sha256").update(value).digest("hex"));

const findings = [];
let synthetic = 0;
const tracked = git(["ls-files"]).split("\n").filter(Boolean);
for (const rel of tracked) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full) || fs.statSync(full).size > 2_000_000) continue;
  const lines = fs.readFileSync(full, "utf-8").split("\n");
  lines.forEach((line, idx) => {
    for (const [name, pattern] of PATTERNS) {
      const match = line.match(pattern);
      if (!match) continue;
      if (isSynthetic(match[0])) synthetic += 1;
      else findings.push(`tree ${rel}:${idx + 1} [${name}]`);
    }
  });
}
const commits = git(["rev-list", "--all", "--count"]).trim();
const history = git(["log", "-p", "--all", "--no-color"]);
for (const [name, pattern] of PATTERNS) {
  const matches = history.match(new RegExp(pattern.source, "g")) ?? [];
  const real = matches.filter((m) => !isSynthetic(m));
  synthetic += matches.length - real.length;
  if (real.length) findings.push(`history [${name}] x${real.length}`);
}
console.log(
  `Secret scan: ${tracked.length} arquivos versionados + histórico (${commits} commits, ` +
    `${(history.length / 1024).toFixed(0)} KiB de diff), ${PATTERNS.length} padrões`,
);
if (findings.length) {
  console.error(`ACHADOS (${findings.length}) — valores omitidos de propósito:`);
  for (const f of findings) console.error(`  ${f}`);
  process.exit(1);
}
console.log(
  `Secret scan: nenhum segredo real encontrado (${synthetic} ocorrência(s) da ` +
    "fixture sintética conhecida, allowlist por hash)",
);
