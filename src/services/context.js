import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const DEFAULT_INSTRUCTION = `Você é um assistente que responde com base em arquivos TXT fornecidos como contexto.
Se a resposta não estiver no contexto, diga que não encontrou a informação no material.
Não invente dados.`;

// Lê agente.txt (instrução) e demais .txt (dados) com confinamento à pasta,
// rejeição de symlinks, limites de tamanho e cache invalidado por mtime/tamanho.
export class ContextService {
  constructor(contextDir, { maxBytes = 64 * 1024 } = {}) {
    this.contextDir = contextDir;
    this.maxBytes = maxBytes;
    this.cache = null;
  }

  #readConfined(filePath, realRoot) {
    const stat = fs.lstatSync(filePath);
    if (stat.isSymbolicLink() || !stat.isFile())
      throw new Error(
        `Arquivo de contexto rejeitado (não é arquivo regular): ${path.basename(filePath)}`,
      );
    const real = fs.realpathSync(filePath);
    if (!real.startsWith(realRoot + path.sep))
      throw new Error(`Arquivo de contexto fora da raiz permitida: ${path.basename(filePath)}`);
    return { text: fs.readFileSync(real, "utf-8"), size: stat.size, mtimeMs: stat.mtimeMs };
  }

  load() {
    if (!fs.existsSync(this.contextDir))
      return { systemInstruction: DEFAULT_INSTRUCTION, documents: [], hash: "empty" };
    const realRoot = fs.realpathSync(this.contextDir);
    const names = fs
      .readdirSync(this.contextDir)
      .filter((n) => n.toLowerCase().endsWith(".txt"))
      .sort();
    const fingerprint = names
      .map((n) => {
        const s = fs.lstatSync(path.join(this.contextDir, n));
        return `${n}:${s.size}:${s.mtimeMs}`;
      })
      .join("|");
    if (this.cache?.fingerprint === fingerprint) return this.cache.value;

    let systemInstruction = DEFAULT_INSTRUCTION;
    const documents = [];
    let total = 0;
    for (const name of names) {
      const { text, size } = this.#readConfined(path.join(this.contextDir, name), realRoot);
      total += size;
      if (name.toLowerCase() === "agente.txt") {
        if (total > this.maxBytes)
          throw new Error(
            `Contexto excede o limite de ${this.maxBytes} bytes (inclui agente.txt).`,
          );
        systemInstruction = text.trim() || DEFAULT_INSTRUCTION;
        continue;
      }
      if (total > this.maxBytes)
        throw new Error(
          `Contexto excede o limite de ${this.maxBytes} bytes; reduza os arquivos em context/.`,
        );
      documents.push({
        name,
        text,
        sha256: crypto.createHash("sha256").update(text).digest("hex"),
      });
    }
    const value = {
      systemInstruction,
      documents,
      hash: crypto
        .createHash("sha256")
        .update(systemInstruction + documents.map((d) => d.sha256).join(""))
        .digest("hex"),
    };
    this.cache = { fingerprint, value };
    return value;
  }
}
