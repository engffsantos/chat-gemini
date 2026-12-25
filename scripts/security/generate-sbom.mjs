#!/usr/bin/env node
// Gera SBOM CycloneDX 1.5 a partir do package-lock.json (sem dependência
// externa: o lock já traz versão, licença, resolved e integrity de cada
// pacote). Saída determinística (sem timestamp) p/ diff revisável.
// Uso: node scripts/security/generate-sbom.mjs [saida]
// Padrão: docs/engineering/evidence/sbom.cdx.json
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./harness.mjs";

const lock = JSON.parse(fs.readFileSync(path.join(ROOT, "package-lock.json"), "utf-8"));
const out = process.argv[2] ?? path.join(ROOT, "docs/engineering/evidence/sbom.cdx.json");

const nameOf = (pkgPath) => pkgPath.split("node_modules/").at(-1);
const purl = (name, version) =>
  `pkg:npm/${name.startsWith("@") ? `%40${name.slice(1)}` : name}@${version}`;
const hashes = (integrity) => {
  if (!integrity?.startsWith("sha512-")) return undefined;
  const hex = Buffer.from(integrity.slice("sha512-".length), "base64").toString("hex");
  return [{ alg: "SHA-512", content: hex }];
};

const entries = Object.entries(lock.packages).filter(([p]) => p !== "");
const components = entries
  .map(([pkgPath, info]) => ({
    type: "library",
    "bom-ref": pkgPath,
    name: nameOf(pkgPath),
    version: info.version,
    scope: info.dev ? "optional" : "required",
    licenses: info.license ? [{ license: { name: info.license } }] : undefined,
    hashes: hashes(info.integrity),
    purl: purl(nameOf(pkgPath), info.version),
    properties: [
      { name: "chat-gemini:dev", value: String(Boolean(info.dev)) },
      ...(info.resolved ? [{ name: "chat-gemini:resolved", value: info.resolved }] : []),
    ],
  }))
  .sort((a, b) => a["bom-ref"].localeCompare(b["bom-ref"]));

// Grafo: resolve cada dependência declarada para o caminho instalado mais
// próximo (node_modules aninhado vence o da raiz), como o Node resolve.
const installed = new Set(entries.map(([p]) => p));
function resolveDep(fromPath, depName) {
  let prefix = fromPath;
  for (;;) {
    const candidate = prefix ? `${prefix}/node_modules/${depName}` : `node_modules/${depName}`;
    if (installed.has(candidate)) return candidate;
    if (!prefix) return null;
    const cut = prefix.lastIndexOf("/node_modules/");
    prefix = cut === -1 ? "" : prefix.slice(0, cut);
  }
}
const dependencies = entries
  .map(([pkgPath, info]) => ({
    ref: pkgPath,
    dependsOn: Object.keys(info.dependencies ?? {})
      .map((dep) => resolveDep(pkgPath, dep))
      .filter(Boolean)
      .sort(),
  }))
  .sort((a, b) => a.ref.localeCompare(b.ref));

const root = lock.packages[""];
const sbom = {
  bomFormat: "CycloneDX",
  specVersion: "1.5",
  version: 1,
  metadata: {
    tools: [{ vendor: "chat-gemini", name: "scripts/security/generate-sbom.mjs", version: "1" }],
    component: {
      type: "application",
      "bom-ref": "root",
      name: root.name,
      version: root.version,
      licenses: [{ license: { name: root.license } }],
      purl: purl(root.name, root.version),
    },
    properties: [
      {
        name: "chat-gemini:package-lock-sha256",
        value: crypto
          .createHash("sha256")
          .update(fs.readFileSync(path.join(ROOT, "package-lock.json")))
          .digest("hex"),
      },
    ],
  },
  components,
  dependencies: [
    {
      ref: "root",
      dependsOn: Object.keys({ ...root.dependencies, ...root.devDependencies })
        .map((dep) => resolveDep("", dep))
        .filter(Boolean)
        .sort(),
    },
    ...dependencies,
  ],
};
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, `${JSON.stringify(sbom, null, 2)}\n`);
const prod = components.filter((c) => c.scope === "required").length;
console.log(
  `SBOM CycloneDX 1.5: ${components.length} componentes (${prod} produção, ` +
    `${components.length - prod} dev) -> ${path.relative(ROOT, out)}`,
);
