#!/usr/bin/env node
// Valida docs/engineering/traceability.json: IDs M1-M122 completos e únicos,
// status válidos e VERIFIED_COMPLETE somente com testes e evidências.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const data = JSON.parse(
  readFileSync(path.join(root, "docs/engineering/traceability.json"), "utf-8"),
);
const STATUSES = new Set([
  "PENDING",
  "IN_PROGRESS",
  "IMPLEMENTED_UNVERIFIED",
  "VERIFIED_COMPLETE",
  "BLOCKED",
  "NOT_APPLICABLE",
]);
const errors = [];
const ids = new Set();
for (const req of data.requirements ?? []) {
  if (ids.has(req.id)) errors.push(`ID duplicado: ${req.id}`);
  ids.add(req.id);
  if (!STATUSES.has(req.status)) errors.push(`${req.id}: status inválido ${req.status}`);
  if (!/^H\d+$/.test(req.story ?? "")) errors.push(`${req.id}: história órfã/inválida`);
  if (req.status === "VERIFIED_COMPLETE") {
    if (!req.tests?.length) errors.push(`${req.id}: VERIFIED_COMPLETE sem testes`);
    if (!req.evidence?.length) errors.push(`${req.id}: VERIFIED_COMPLETE sem evidência`);
    if (!req.files?.length) errors.push(`${req.id}: VERIFIED_COMPLETE sem arquivos`);
  }
  if (req.status === "NOT_APPLICABLE" && !req.residual_risk)
    errors.push(`${req.id}: NOT_APPLICABLE sem justificativa`);
}
for (let i = 1; i <= 122; i++) if (!ids.has(`M${i}`)) errors.push(`ID ausente: M${i}`);
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
const byStatus = {};
for (const r of data.requirements) byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
console.log(`traceability OK: ${data.requirements.length} requisitos`, byStatus);
