// ZAP D10: preserva o alerta e falha fechado para qualquer observação não revisada.
// Apenas dois alertas informativos, reproduzidos no commit 05dd621, são aceitos:
// 10027: comentário do pacote Marked, "generated from files in ./src/".
// 10049-1: no-store intencional (DAST local exige essa política).
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ORIGIN = "http://127.0.0.1:4174";
const CACHE_PATHS = new Set(["/", "/styles.css", "/robots.txt", "/sitemap.xml"]);
const VENDOR_PATH = "/vendor/marked/marked.umd.js";
const VENDOR_COMMENT = "The code in this file is generated from files in ./src/";

export function triageZap(report, log, vendor) {
  const summary = log.match(
    /FAIL-NEW:\s*(\d+)\s+FAIL-INPROG:\s*(\d+)\s+WARN-NEW:\s*(\d+)\s+WARN-INPROG:\s*(\d+)/,
  );
  if (!summary || Number(summary[1]) || Number(summary[2]) || Number(summary[4])) {
    throw new Error("ZAP: falha ou resumo incompleto.");
  }
  const ids = [...log.matchAll(/^WARN-NEW:.*?\[(\d+)\]/gm)].map((match) => match[1]);
  if (ids.length !== Number(summary[3]) || new Set(ids).size !== ids.length) {
    throw new Error("ZAP: contagem de avisos divergente.");
  }
  if (
    !Array.isArray(report?.site) ||
    report.site.length === 0 ||
    report.site.some((site) => !Array.isArray(site.alerts))
  ) {
    throw new Error("ZAP: relatório ausente/incompleto.");
  }
  const alerts = report.site.flatMap((site) => site.alerts);
  if (alerts.some((alert) => String(alert.riskcode) !== "0")) {
    throw new Error("ZAP: achado acima de informativo; revisão necessária.");
  }
  const reviewed = [];
  for (const id of ids) {
    if (id !== "10027" && id !== "10049") throw new Error(`ZAP: aviso não revisado ${id}`);
    const findings = alerts.filter((alert) => String(alert.pluginid) === id);
    if (!findings.length) throw new Error(`ZAP: evidência faltante do alerta ${id}`);
    for (const alert of findings) {
      if (!Array.isArray(alert.instances) || !alert.instances.length)
        throw new Error(`ZAP: instâncias faltantes do alerta ${id}`);
      for (const row of alert.instances) {
        const url = new URL(row.uri);
        if (url.origin !== ORIGIN || url.search || url.hash || row.method !== "GET") {
          throw new Error(`ZAP: contexto não revisado ${id}`);
        }
        if (id === "10027") {
          if (
            url.pathname !== VENDOR_PATH ||
            !vendor.includes(VENDOR_COMMENT) ||
            typeof row.evidence !== "string" ||
            !row.evidence.includes("generated from files in") ||
            !vendor.includes(row.evidence.trim())
          ) {
            throw new Error("ZAP: comentário diferente do conhecido no Marked.");
          }
        } else if (alert.alertRef !== "10049-1" || !CACHE_PATHS.has(url.pathname)) {
          throw new Error("ZAP: regra/cache/URL diferente da observação revisada.");
        }
      }
      reviewed.push(alert);
    }
  }
  return reviewed;
}

async function main() {
  const [jsonFile, logFile] = process.argv.slice(2);
  const vendor = fs.readFileSync("node_modules/marked/lib/marked.umd.js", "utf8");
  const reviewed = triageZap(
    JSON.parse(fs.readFileSync(jsonFile, "utf8")),
    fs.readFileSync(logFile, "utf8"),
    vendor,
  );
  for (const alert of reviewed) {
    for (const row of alert.instances) {
      if (String(alert.pluginid) === "10049") {
        const response = await fetch(row.uri);
        await response.arrayBuffer();
        if (
          !response.headers
            .get("cache-control")
            ?.split(",")
            .map((v) => v.trim())
            .includes("no-store")
        )
          throw new Error("ZAP: no-store não confirmado no servidor.");
      }
      console.log(
        `ZAP: observação informativa revisada (não suprimida) ${alert.pluginid} ${row.uri}`,
      );
    }
  }
  console.log("ZAP: nenhum achado acima de informativo e nenhum aviso novo não revisado.");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
