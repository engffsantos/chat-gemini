import crypto from "node:crypto";
import { checkInput, redactSensitive } from "./policy.js";

// Catálogo de conhecimento (W7/H14): metadados, proveniência, hash SHA-256,
// deduplicação, versionamento, ACL determinística ANTES de qualquer inferência,
// citações verificáveis, exclusão e auditoria (sem conteúdo nos eventos).
// Formatos seguros nesta etapa: txt/md/csv (texto UTF-8 validado). PDF/DOCX são
// condicionais: exigem parser isolado e validação MIME/conteúdo (M63), ainda
// não adotados para não adicionar dependência pesada/insegura sem orçamento.
export const SUPPORTED_FORMATS = new Set(["txt", "md", "csv"]);
const CLASSIFICATIONS = new Set(["public", "internal", "confidential"]);
// R2/R3: papéis/principais conhecidos do modo single-user honesto. Token
// compartilhado NÃO é identidade (todos são "access-user", D3 aberto): por
// isso curadoria é só admin e ACL não aceita papel/usuário inventado.
const KNOWN_ROLES = new Set(["local", "admin"]);
const KNOWN_PRINCIPALS = new Set(["local-user", "local-admin", "access-user"]);
export const sha256 = (text) => crypto.createHash("sha256").update(text, "utf-8").digest("hex");

function fail(code, message) {
  return Object.assign(new Error(message), { code });
}

export function validateDocumentContent(format, content, maxBytes = 128 * 1024) {
  if (!SUPPORTED_FORMATS.has(format))
    throw fail(
      "FORMAT_NOT_SUPPORTED",
      `Formato '${format}' não suportado; use txt, md ou csv (PDF/DOCX condicionais, ver M63).`,
    );
  if (typeof content !== "string" || !content.trim())
    throw fail("INVALID_DOCUMENT", "Conteúdo do documento vazio ou inválido.");
  if (Buffer.byteLength(content, "utf-8") > maxBytes)
    throw fail("DOCUMENT_TOO_LARGE", `Documento excede ${maxBytes} bytes.`);
  if (content.includes("\0")) throw fail("INVALID_DOCUMENT", "Conteúdo binário rejeitado.");
  // Rejeita controles além de \n \r \t (provável binário disfarçado).
  if (/[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(content))
    throw fail("INVALID_DOCUMENT", "Caracteres de controle rejeitados.");
  if (format === "csv") {
    // Validação estrutural simples: aspas balanceadas por linha lógica.
    let inQuotes = false;
    for (const ch of content) if (ch === '"') inQuotes = !inQuotes;
    if (inQuotes) throw fail("INVALID_DOCUMENT", "CSV com aspas não balanceadas.");
  }
  return content;
}

// CSV -> texto indexável "coluna: valor" por linha (sem executar fórmulas:
// células iniciadas por =,+,-,@ são prefixadas com apóstrofo, anti CSV-injection).
export function csvToText(content, maxBytes = 128 * 1024) {
  validateDocumentContent("csv", content, maxBytes);
  // Só strings validadas e limitadas chegam ao parser; não iterar length de objeto.
  const chars = Array.from(content);
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;
  let offset = 0;
  let skipNext = false;
  for (const ch of chars) {
    const next = chars[++offset];
    if (skipNext) {
      skipNext = false;
      continue;
    }
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        skipNext = true;
      } else if (ch === '"') inQuotes = false;
      else cell += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell.replace(/\r$/, ""));
    rows.push(row);
  }
  const clean = rows.filter((r) => r.some((c) => c.trim() !== ""));
  if (!clean.length) return "";
  const [header, ...data] = clean;
  // Header também é neutralizado (B2): fórmula no cabeçalho e '|' que
  // forjaria separador de colunas no texto indexável/citado.
  const safe = (v) => {
    const text = String(v).replace(/\\/g, "\\\\").replace(/\|/g, "\\|");
    return /^[=+\-@\t\r]/.test(text.trimStart()) ? `'${text}` : text;
  };
  if (!data.length) return header.map((h) => safe(h.trim())).join(" | ");
  const labels = header.map((h) => safe(h.trim()));
  const lines = [];
  let outputBytes = 0;
  for (const r of data) {
    const line = labels.map((label, i) => `${label}: ${safe((r[i] ?? "").trim())}`).join("; ");
    outputBytes += Buffer.byteLength(line, "utf-8") + 1;
    if (outputBytes > maxBytes * 4)
      throw fail("DOCUMENT_TOO_LARGE", "Texto extraído do CSV excede o limite de expansão.");
    lines.push(line);
  }
  return lines.join("\n");
}

export function extractText(format, content, maxBytes) {
  if (format === "csv") return csvToText(content, maxBytes);
  return content; // txt/md: texto puro; MD nunca é renderizado como HTML da fonte
}

export class KnowledgeCatalog {
  constructor({
    maxBytes = 128 * 1024,
    maxDocuments = 200,
    maxTotalBytes = 8 * 1024 * 1024,
    maxVersionsPerDoc = 10,
    now = () => Date.now(),
  } = {}) {
    this.maxBytes = maxBytes;
    this.maxDocuments = maxDocuments;
    this.maxTotalBytes = maxTotalBytes;
    this.maxVersionsPerDoc = maxVersionsPerDoc;
    this.now = now;
    this.documents = new Map(); // id -> doc (todas as versões)
    this.byHash = new Map(); // sha256 -> id (dedupe global por bytes)
    this.audit = [];
    this.tombstones = new Set(); // hashes excluídos: não re-semear automaticamente
    this.seedIds = new Set(); // ids gerenciados por syncSeed (reconciliação M6)
    this.seedRejected = new Set(); // R12: hash de seed rejeitado já auditado
  }

  #totalBytes() {
    let total = 0;
    for (const doc of this.documents.values())
      for (const v of doc.versions) total += Buffer.byteLength(v.content, "utf-8");
    return total;
  }

  #audit(actor, action, docId, detail = {}) {
    this.audit.push({
      at: new Date(this.now()).toISOString(),
      actor: actor?.id ?? "unknown",
      action,
      docId,
      ...detail, // nunca conteúdo do documento
    });
    if (this.audit.length > 1000) this.audit.splice(0, this.audit.length - 1000);
  }

  canRead(principal, doc) {
    if (!principal || !doc || doc.state !== "ready") return false;
    const isAdmin = (principal.roles ?? []).includes("admin");
    // R3: "confidential" não é só rótulo — ACL de papel não abre; só dono/admin.
    if (doc.classification === "confidential") return isAdmin || doc.owner === principal.id;
    if (doc.classification === "public") return true;
    if (doc.owner === principal.id) return true;
    if (doc.acl.users.includes(principal.id)) return true;
    return (principal.roles ?? []).some((r) => doc.acl.roles.includes(r));
  }

  // Ingestão idempotente: mesmos bytes -> mesmo documento, sem nova versão (M61).
  // Mesmo id com bytes novos -> nova versão imutável; versão ativa é a última (M62).
  ingest(
    { id, title, format, content, source, owner, classification = "internal", acl, license },
    actor,
  ) {
    if (!actor?.id) throw fail("UNAUTHORIZED", "Ingestão exige ator identificado.");
    const isAdmin = (actor.roles ?? []).includes("admin");
    // R2/R3: ingestão/curadoria só admin. Portador do token compartilhado
    // ("access-user") não envenena o RAG nem define classification/acl.
    // No loopback single-user o principal já é admin; com tokens, exige
    // APP_ADMIN_TOKEN. Identidade por pessoa continua dependendo de D3.
    if (!isAdmin)
      throw fail(
        "FORBIDDEN",
        "Ingestão de conhecimento exige papel admin (token de acesso não é curadoria).",
      );
    validateDocumentContent(format, content, this.maxBytes);
    if (!CLASSIFICATIONS.has(classification))
      throw fail("INVALID_DOCUMENT", "Classificação inválida.");
    for (const [field, value, cap] of [
      ["title", title, 200],
      ["source", source, 500],
      ["license", license, 200],
    ]) {
      if (typeof value !== "string" || !value.trim())
        throw fail("INVALID_DOCUMENT", `Metadado obrigatório ausente: ${field} (M60).`);
      if (value.length > cap)
        throw fail("INVALID_DOCUMENT", `Metadado ${field} excede ${cap} caracteres.`);
    }
    if (id !== undefined && id !== null && typeof id !== "string")
      throw fail("INVALID_DOCUMENT", "ID de documento inválido.");
    if (
      acl !== undefined &&
      (typeof acl !== "object" ||
        acl === null ||
        Array.isArray(acl) ||
        ["users", "roles"].some(
          (k) =>
            acl[k] !== undefined &&
            (!Array.isArray(acl[k]) || acl[k].some((v) => typeof v !== "string")),
        ))
    )
      throw fail("INVALID_DOCUMENT", "ACL inválida.");
    // R3: ACL só com papéis/principais conhecidos (+ dono do documento);
    // "public" é decisão de admin (ingestão já é admin-only) e nunca vem
    // acompanhada de ACL que amplie além do declarado.
    if (acl !== undefined) {
      for (const role of acl.roles ?? [])
        if (!KNOWN_ROLES.has(role))
          throw fail("INVALID_DOCUMENT", `ACL com papel desconhecido: ${role}.`);
      for (const user of acl.users ?? [])
        if (!KNOWN_PRINCIPALS.has(user) && user !== (owner ?? actor.id))
          throw fail("INVALID_DOCUMENT", "ACL com usuário desconhecido neste modo single-user.");
    }
    // Scan de segredo no documento (B7): bloqueia antes de indexar; achados
    // carregam só tipo/contagem, nunca o valor.
    const scan = checkInput(content);
    if (scan.blocked)
      throw Object.assign(
        fail("SECRET_IN_DOCUMENT", "Documento contém padrão de segredo e foi bloqueado."),
        { findings: scan.findings },
      );
    const hash = sha256(content);
    const existingId = this.byHash.get(hash);
    if (existingId && (!id || id === existingId)) {
      const existing = this.documents.get(existingId);
      // Dedupe sem vazamento (B1): sem ACL de leitura, nenhum metadado do
      // documento existente é devolvido. Sem auditoria de no-op (M10).
      if (!this.canRead(actor, existing)) return { doc: null, deduplicated: true };
      return { doc: this.#public(existing), deduplicated: true };
    }
    if (this.#totalBytes() + Buffer.byteLength(content, "utf-8") > this.maxTotalBytes)
      throw fail("CATALOG_LIMIT", "Limite total de bytes do catálogo atingido.");
    const docId = id ?? `doc-${hash.slice(0, 12)}`;
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(docId))
      throw fail("INVALID_DOCUMENT", "ID de documento inválido.");
    const version = {
      version: 1,
      sha256: hash,
      content,
      text: extractText(format, content, this.maxBytes),
      ingestedBy: actor.id,
      ingestedAt: new Date(this.now()).toISOString(),
      source,
    };
    let doc = this.documents.get(docId);
    if (!doc && this.documents.size >= this.maxDocuments)
      throw fail("CATALOG_LIMIT", "Limite de documentos do catálogo atingido.");
    if (doc) {
      if (doc.owner !== (owner ?? actor.id) && !isAdmin)
        throw fail("FORBIDDEN", "Documento pertence a outro proprietário.");
      // R13: max+1, não active+1 — restaurar v1 não colide com v2 existente.
      version.version = Math.max(...doc.versions.map((v) => v.version)) + 1;
      doc.versions.push(version);
      doc.activeVersion = version.version;
      Object.assign(doc, { title, format, source, classification, license, state: "ready" });
      if (acl) doc.acl = normalizeAcl(acl);
    } else {
      doc = {
        id: docId,
        title,
        format,
        source,
        owner: owner ?? actor.id,
        classification,
        license,
        acl: normalizeAcl(acl),
        state: "ready",
        activeVersion: 1,
        versions: [version],
        createdAt: version.ingestedAt,
      };
      this.documents.set(docId, doc);
    }
    // Cap de versões (M5/M6): poda as mais antigas não ativas e seus hashes.
    while (doc.versions.length > this.maxVersionsPerDoc) {
      const idx = doc.versions.findIndex((v) => v.version !== doc.activeVersion);
      if (idx < 0) break;
      const [pruned] = doc.versions.splice(idx, 1);
      if (this.byHash.get(pruned.sha256) === docId) this.byHash.delete(pruned.sha256);
    }
    this.byHash.set(hash, docId);
    this.tombstones.delete(hash);
    this.#audit(actor, "ingest", docId, { version: version.version, sha256: hash });
    return { doc: this.#public(doc), deduplicated: false };
  }

  // Semeia a partir de context/ (compatibilidade TXT) sem ressuscitar
  // excluídos. Reconcilia (M6): arquivo removido da pasta sai do catálogo;
  // sem mudança, nenhum ingest/auditoria acontece (M10). O id inclui hash
  // do nome: "a b.txt" e "a_b.txt" não colidem (M10).
  syncSeed(documents, actor = { id: "local-user", roles: ["local", "admin"] }) {
    const seen = new Set();
    for (const d of documents) {
      if (this.tombstones.has(d.sha256)) continue;
      const format = d.name.toLowerCase().endsWith(".md")
        ? "md"
        : d.name.toLowerCase().endsWith(".csv")
          ? "csv"
          : "txt";
      const slug = d.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 40);
      const id = `ctx-${slug}-${sha256(d.name).slice(0, 12)}`;
      seen.add(id);
      const existing = this.documents.get(id);
      const active = existing?.versions.find((v) => v.version === existing.activeVersion);
      if (existing && active?.sha256 === d.sha256 && existing.title === d.name) {
        this.seedIds.add(id);
        for (const k of [...this.seedRejected])
          if (k.startsWith(`${id}:`)) this.seedRejected.delete(k);
        continue; // inalterado: sem nova versão, sem auditoria
      }
      try {
        this.ingest(
          {
            id,
            title: d.name,
            format,
            content: d.text,
            source: `context/${d.name}`,
            owner: actor.id,
            classification: "internal",
            acl: { users: [], roles: ["local"] },
            license: "uso local (arquivo do operador)",
          },
          actor,
        );
        this.seedIds.add(id);
      } catch (error) {
        // Seed com segredo/limite não derruba o chat; registra só o código.
        // R12: audita uma vez por hash — chat repetido não expulsa eventos
        // reais do cap de auditoria. Hash novo (arquivo corrigido) reaudita.
        const key = `${id}:${d.sha256}`;
        if (!this.seedRejected.has(key)) {
          this.seedRejected.add(key);
          if (this.seedRejected.size > 1000)
            this.seedRejected.delete(this.seedRejected.values().next().value);
          this.#audit(actor, "seed_rejected", id, {
            code: error?.code ?? "INVALID_DOCUMENT",
            ...(error?.findings ? { findings: error.findings } : {}),
          });
        }
      }
    }
    for (const id of [...this.seedIds]) {
      if (!seen.has(id) && this.documents.has(id)) {
        const doc = this.documents.get(id);
        for (const v of doc.versions)
          if (this.byHash.get(v.sha256) === id) this.byHash.delete(v.sha256);
        this.documents.delete(id);
        this.#audit(actor, "seed_removed", id, {});
      }
      if (!seen.has(id)) this.seedIds.delete(id);
    }
  }

  #public(doc) {
    const active = doc.versions.find((v) => v.version === doc.activeVersion);
    return {
      id: doc.id,
      title: doc.title,
      format: doc.format,
      source: doc.source,
      owner: doc.owner,
      classification: doc.classification,
      license: doc.license,
      acl: doc.acl,
      state: doc.state,
      activeVersion: doc.activeVersion,
      versions: doc.versions.map((v) => ({
        version: v.version,
        sha256: v.sha256,
        ingestedBy: v.ingestedBy,
        ingestedAt: v.ingestedAt,
        source: v.source,
      })),
      sha256: active?.sha256,
      createdAt: doc.createdAt,
    };
  }

  listAuthorized(principal) {
    return [...this.documents.values()]
      .filter((d) => this.canRead(principal, d))
      .map((d) => this.#public(d));
  }

  // Conteúdo somente após ACL (M43): quem não pode ler não recebe nem metadado.
  authorizedContent(principal, { ids } = {}) {
    return [...this.documents.values()]
      .filter((d) => this.canRead(principal, d))
      .filter((d) => !ids || ids.includes(d.id))
      .map((d) => {
        const active = d.versions.find((v) => v.version === d.activeVersion);
        return {
          id: d.id,
          name: d.title,
          version: d.activeVersion,
          sha256: active.sha256,
          text: active.text,
          source: d.source,
        };
      });
  }

  // Uso interno do indexador: conteúdo completo entra no índice, mas a busca
  // filtra por ACL antes de pontuar; nunca expor direto a um principal.
  allContentForIndex() {
    return [...this.documents.values()]
      .filter((d) => d.state === "ready")
      .map((d) => {
        const active = d.versions.find((v) => v.version === d.activeVersion);
        return {
          id: d.id,
          name: d.title,
          version: d.activeVersion,
          sha256: active.sha256,
          text: active.text,
          source: d.source,
        };
      });
  }

  getAuthorized(principal, id) {
    const doc = this.documents.get(id);
    if (!doc || !this.canRead(principal, doc)) return null;
    return this.#public(doc);
  }

  // Restaura versão anterior como ativa (rollback auditado, M62/M46).
  restoreVersion(principal, id, version) {
    const doc = this.documents.get(id);
    if (!doc) throw fail("NOT_FOUND", "Documento não encontrado.");
    if (doc.owner !== principal.id && !(principal.roles ?? []).includes("admin"))
      throw fail("FORBIDDEN", "Sem permissão para restaurar versão.");
    if (!doc.versions.some((v) => v.version === version))
      throw fail("NOT_FOUND", "Versão não encontrada.");
    doc.activeVersion = version;
    doc.state = "ready";
    this.#audit(principal, "restore_version", id, { version });
    return this.#public(doc);
  }

  delete(principal, id) {
    const doc = this.documents.get(id);
    if (!doc) throw fail("NOT_FOUND", "Documento não encontrado.");
    if (doc.owner !== principal.id && !(principal.roles ?? []).includes("admin"))
      throw fail("FORBIDDEN", "Sem permissão para excluir documento.");
    for (const v of doc.versions) {
      // R13: só apaga índice/tombstone se o hash aponta para ESTE doc;
      // mesmo conteúdo sob outro id mantém dedupe e não é tombstonado.
      if (this.byHash.get(v.sha256) === id) {
        this.byHash.delete(v.sha256);
        this.tombstones.add(v.sha256);
      }
    }
    this.documents.delete(id);
    this.#audit(principal, "delete", id, { versions: doc.versions.length });
    return { deleted: id };
  }

  // R11: documentos próprios (sem seed de context/) para exportação.
  listOwned(principal) {
    return [...this.documents.values()]
      .filter((d) => d.owner === principal?.id && !this.seedIds.has(d.id))
      .map((d) => this.#public(d));
  }

  // R11: exclusão dos documentos do próprio principal (export/delete).
  // Seed de context/ é arquivo do operador, não dado do usuário: fica fora.
  deleteByOwner(principal) {
    let deleted = 0;
    for (const doc of [...this.documents.values()]) {
      if (doc.owner !== principal?.id || this.seedIds.has(doc.id)) continue;
      this.delete(principal, doc.id);
      deleted += 1;
    }
    return { deletedDocuments: deleted };
  }

  // Citação verificável (M71): resolve id+versão+trecho autorizado e confere
  // que o trecho existe literalmente na versão citada e o hash confere.
  makeCitation(docId, version, excerpt) {
    return { docId, version, excerpt: String(excerpt).slice(0, 500) };
  }

  verifyCitation(principal, citation) {
    if (!citation || typeof citation !== "object") return { valid: false, reason: "formato" };
    const doc = this.documents.get(citation.docId);
    if (!doc || !this.canRead(principal, doc)) return { valid: false, reason: "sem_acesso" };
    const version = doc.versions.find((v) => v.version === citation.version);
    if (!version) return { valid: false, reason: "versao_inexistente" };
    if (sha256(version.content) !== version.sha256)
      return { valid: false, reason: "hash_divergente" };
    if (citation.sha256 && citation.sha256 !== version.sha256)
      return { valid: false, reason: "hash_divergente" };
    if (typeof citation.excerpt !== "string" || !citation.excerpt)
      return { valid: false, reason: "trecho_nao_encontrado" };
    // Com offsets (M7): o trecho precisa ser exatamente o slice original
    // (ou sua forma redigida) — substring genérica em outro lugar não basta.
    if (Number.isInteger(citation.start) && Number.isInteger(citation.end)) {
      if (
        citation.start < 0 ||
        citation.end > version.text.length ||
        citation.end <= citation.start
      )
        return { valid: false, reason: "offsets_invalidos" };
      const slice = version.text.slice(citation.start, citation.end);
      const excerptEnd = citation.start + citation.excerpt.length;
      const expected = version.text.slice(citation.start, Math.min(citation.end, excerptEnd));
      if (citation.excerpt !== expected && citation.excerpt !== redactSensitive(expected))
        return { valid: false, reason: "trecho_nao_encontrado" };
      void slice;
    } else if (
      !version.text.includes(citation.excerpt) &&
      !redactSensitive(version.text).includes(citation.excerpt)
    )
      return { valid: false, reason: "trecho_nao_encontrado" };
    return {
      valid: true,
      docId: doc.id,
      title: doc.title,
      version: version.version,
      sha256: version.sha256,
      source: version.source,
    };
  }

  verifyIntegrity(id) {
    const doc = this.documents.get(id);
    if (!doc) return { valid: false, reason: "inexistente" };
    const bad = doc.versions.filter((v) => sha256(v.content) !== v.sha256);
    return { valid: bad.length === 0, versions: doc.versions.length, corrupted: bad.length };
  }

  auditLog(principal) {
    if (!(principal?.roles ?? []).includes("admin"))
      throw fail("FORBIDDEN", "Auditoria exige papel admin.");
    return [...this.audit];
  }
}

function normalizeAcl(acl) {
  const list = (v) =>
    Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.length <= 128).slice(0, 50) : [];
  return { users: list(acl?.users), roles: list(acl?.roles) };
}
