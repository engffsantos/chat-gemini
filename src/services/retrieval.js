import crypto from "node:crypto";
import { estimateTokens } from "./prompt.js";

// RAG local (W8/H17), custo zero: chunking reproduzível, BM25 próprio,
// embeddings determinísticos simulados (hash, sem modelo externo), fusão
// híbrida RRF e reranking simples. ACL é filtro ANTES da pontuação: chunk de
// documento não autorizado nunca entra no ranking (M43/M67/M68).
// A estratégia padrão é decidida pelo benchmark em evals/rag-benchmark.mjs;
// componentes sem benefício mensurável ficam opt-in, não padrão.
export const EMBEDDING_MODEL = "hash-embed-v1";
export const EMBEDDING_DIM = 64;

const STOPWORDS = new Set(
  "a o e de da do das dos em no na nos nas um uma uns umas que qual quais como para por com sem ao aos à às se é são foi ser tem têm mais muito já ou mas também quando onde quem isso esse essa este esta seu sua seus suas meu minha pelo pela pelos pelas sobre entre após antes durante".split(
    " ",
  ),
);

export function tokenize(text) {
  return String(text)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2 && !STOPWORDS.has(t));
}

const sha = (s) => crypto.createHash("sha256").update(s, "utf-8").digest("hex");

// Chunking contíguo (M7/M65): chunk.text é SEMPRE doc.text.slice(start,end)
// — offsets verificáveis literalmente, sem cauda de overlap inventada.
// Janela com teto de caracteres, quebra preferencial em newline e overlap.
export function chunkDocument(doc, { maxChars = 600, overlap = 80 } = {}) {
  const text = doc.text ?? "";
  if (!text.trim()) return [];
  const chunks = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(text.length, start + maxChars);
    if (end < text.length) {
      const newline = text.lastIndexOf("\n", end);
      if (newline > start + maxChars * 0.6) end = newline;
    }
    const slice = text.slice(start, end);
    if (slice.trim()) chunks.push({ text: slice, start, end });
    if (end >= text.length) break;
    const next = Math.max(end - overlap, start + 1);
    // Avança até início de linha quando possível, sem regredir.
    const lineStart = text.indexOf("\n", next);
    start = lineStart >= 0 && lineStart < end ? lineStart + 1 : next;
    if (start <= chunks.at(-1)?.start) start = end;
  }
  return chunks.map((c, i) => ({
    chunkId: `${doc.id}@v${doc.version}#${i}`,
    docId: doc.id,
    title: doc.name,
    version: doc.version,
    source: doc.source,
    docSha256: doc.sha256,
    chunkSha256: sha(c.text),
    start: c.start,
    end: c.end,
    text: c.text,
    tokens: estimateTokens(c.text),
  }));
}

// Embedding determinístico simulado: hashing de tokens + trigramas de
// caracteres em 64 dimensões, normalizado. NÃO é modelo semântico real;
// serve para contrato/benchmark local sem custo nem rede (M66).
export function embed(text, { model = EMBEDDING_MODEL, dim = EMBEDDING_DIM } = {}) {
  if (model !== EMBEDDING_MODEL || dim !== EMBEDDING_DIM)
    throw Object.assign(new Error(`Embedding incompatível: ${model}/${dim}`), {
      code: "EMBEDDING_MISMATCH",
    });
  const vec = new Float64Array(dim);
  const add = (feature, weight) => {
    const h = crypto.createHash("sha256").update(feature).digest();
    const idx = h.readUInt16BE(0) % dim;
    vec[idx] += (h[2] % 2 === 0 ? 1 : -1) * weight;
  };
  for (const token of tokenize(text)) {
    add(`t:${token}`, 1);
    for (let i = 0; i + 3 <= token.length; i++) add(`g:${token.slice(i, i + 3)}`, 0.3);
  }
  const norm = Math.sqrt(vec.reduce((a, v) => a + v * v, 0)) || 1;
  return [...vec].map((v) => v / norm);
}

const cosine = (a, b) => a.reduce((acc, v, i) => acc + v * b[i], 0);

export class RetrievalIndex {
  constructor({
    embeddingModel = EMBEDDING_MODEL,
    embeddingDim = EMBEDDING_DIM,
    maxChunks = 20_000,
  } = {}) {
    this.maxChunks = maxChunks;
    if (embeddingModel !== EMBEDDING_MODEL || embeddingDim !== EMBEDDING_DIM)
      throw Object.assign(new Error("Índice rejeita mistura de modelo/dimensão de embedding."), {
        code: "EMBEDDING_MISMATCH",
      });
    this.embeddingModel = embeddingModel;
    this.embeddingDim = embeddingDim;
    this.chunks = [];
    this.fingerprint = "empty";
    this.byDoc = new Map(); // docId -> {key, chunks} p/ sync incremental (M5)
  }

  #prepare(chunks) {
    for (const chunk of chunks) {
      chunk.termFreq = new Map();
      for (const t of tokenize(`${chunk.title} ${chunk.text}`))
        chunk.termFreq.set(t, (chunk.termFreq.get(t) ?? 0) + 1);
      chunk.length = [...chunk.termFreq.values()].reduce((a, b) => a + b, 0) || 1;
      chunk.vector = embed(`${chunk.title} ${chunk.text}`);
    }
    return chunks;
  }

  #commit() {
    this.chunks = [...this.byDoc.values()].flatMap((e) => e.chunks);
    this.fingerprint = sha(
      [...this.byDoc.entries()]
        .map(([id, e]) => `${id}:${e.key}`)
        .sort()
        .join("|"),
    );
  }

  // Sync incremental (M5): só re-chunka documentos novos/alterados e remove
  // os que saíram; o caminho do chat não reindexa o catálogo inteiro.
  syncDocuments(documents, opts = {}) {
    const seen = new Set();
    let changed = 0;
    const staged = new Map(this.byDoc);
    for (const doc of documents) {
      seen.add(doc.id);
      const key = `${doc.version}:${doc.sha256}`;
      if (staged.get(doc.id)?.key === key) continue;
      staged.set(doc.id, { key, chunks: this.#prepare(chunkDocument(doc, opts)) });
      changed += 1;
    }
    for (const id of [...staged.keys()])
      if (!seen.has(id)) {
        staged.delete(id);
        changed += 1;
      }
    const total = [...staged.values()].reduce((a, e) => a + e.chunks.length, 0);
    if (total > this.maxChunks)
      throw Object.assign(new Error("Limite de chunks do índice atingido."), {
        code: "INDEX_LIMIT",
      });
    this.byDoc = staged;
    this.#commit();
    return { chunks: this.chunks.length, changed, fingerprint: this.fingerprint };
  }

  // Reindexação atômica: constrói estruturas novas e só então troca (M72).
  reindex(documents, opts = {}) {
    const staged = new Map();
    for (const doc of documents)
      staged.set(doc.id, {
        key: `${doc.version}:${doc.sha256}`,
        chunks: this.#prepare(chunkDocument(doc, opts)),
      });
    const total = [...staged.values()].reduce((a, e) => a + e.chunks.length, 0);
    if (total > this.maxChunks)
      throw Object.assign(new Error("Limite de chunks do índice atingido."), {
        code: "INDEX_LIMIT",
      });
    this.byDoc = staged;
    this.#commit();
    return { chunks: this.chunks.length, fingerprint: this.fingerprint };
  }

  removeDocument(docId) {
    this.byDoc.delete(docId);
    this.#commit();
    return { chunks: this.chunks.length };
  }

  #allowed(allowedDocIds) {
    return allowedDocIds ? this.chunks.filter((c) => allowedDocIds.has(c.docId)) : [...this.chunks];
  }

  #bm25(query, pool) {
    const terms = [...new Set(tokenize(query))];
    // Estatísticas SÓ do pool autorizado (B4): df/avg/N de documentos sem
    // ACL não influenciam score nem vazam existência por ranking.
    const n = pool.length || 1;
    const avgLength = pool.length ? pool.reduce((a, c) => a + c.length, 0) / pool.length : 1;
    const df = new Map(
      terms.map((term) => [term, pool.filter((c) => c.termFreq.has(term)).length]),
    );
    const k1 = 1.5;
    const b = 0.75;
    return pool
      .map((chunk) => {
        let score = 0;
        for (const term of terms) {
          const tf = chunk.termFreq.get(term) ?? 0;
          if (!tf) continue;
          const docFreq = df.get(term) ?? 0;
          const idf = Math.log(1 + (n - docFreq + 0.5) / (docFreq + 0.5));
          score += (idf * (tf * (k1 + 1))) / (tf + k1 * (1 - b + (b * chunk.length) / avgLength));
        }
        return { chunk, score };
      })
      .filter((r) => r.score > 0)
      .sort((a, b2) => b2.score - a.score || a.chunk.chunkId.localeCompare(b2.chunk.chunkId));
  }

  #semantic(query, pool) {
    const qv = embed(query);
    return pool
      .map((chunk) => ({ chunk, score: cosine(qv, chunk.vector) }))
      .filter((r) => r.score > 0.05)
      .sort((a, b) => b.score - a.score || a.chunk.chunkId.localeCompare(b.chunk.chunkId));
  }

  // Reranking simples e determinístico: cobertura de termos + frase exata +
  // título. Deadline implícito: opera só sobre o top-N já recuperado (M70).
  #rerank(query, ranked) {
    const terms = [...new Set(tokenize(query))];
    const phrase = query.trim().toLowerCase();
    return ranked
      .map((r, i) => {
        const covered = terms.filter((t) => r.chunk.termFreq.has(t)).length;
        const coverage = terms.length ? covered / terms.length : 0;
        const phraseBonus =
          phrase.length > 8 && r.chunk.text.toLowerCase().includes(phrase) ? 1 : 0;
        const titleBonus = terms.some((t) => tokenize(r.chunk.title).includes(t)) ? 0.5 : 0;
        return { ...r, score: coverage * 2 + phraseBonus + titleBonus + 1 / (i + 2) };
      })
      .sort((a, b) => b.score - a.score || a.chunk.chunkId.localeCompare(b.chunk.chunkId));
  }

  search(query, { k = 5, allowedDocIds = null, strategy = "bm25" } = {}) {
    k = Math.max(1, Math.min(Number.isInteger(k) ? k : 5, 20));
    const pool = this.#allowed(allowedDocIds); // ACL antes de pontuar
    if (strategy === "integral") {
      // R10: teto duro também em integral — catálogo grande não vira prompt
      // ilimitado (custo/latência). k continua sendo o piso pedido.
      const maxChunks = Math.max(k, 100);
      const maxChars = 60_000;
      const out = [];
      let chars = 0;
      for (const chunk of pool) {
        if (out.length >= maxChunks || chars + chunk.text.length > maxChars) break;
        out.push({ chunk, score: 1 });
        chars += chunk.text.length;
      }
      return out;
    }
    let ranked;
    if (strategy === "bm25") ranked = this.#bm25(query, pool);
    else if (strategy === "embedding") ranked = this.#semantic(query, pool);
    else if (strategy === "hybrid" || strategy === "hybrid-rerank") {
      const fused = new Map();
      for (const list of [this.#bm25(query, pool), this.#semantic(query, pool)])
        list.forEach((r, i) => {
          const prev = fused.get(r.chunk.chunkId) ?? { chunk: r.chunk, score: 0 };
          prev.score += 1 / (60 + i + 1); // RRF determinístico
          fused.set(r.chunk.chunkId, prev);
        });
      ranked = [...fused.values()].sort(
        (a, b) => b.score - a.score || a.chunk.chunkId.localeCompare(b.chunk.chunkId),
      );
      if (strategy === "hybrid-rerank") ranked = this.#rerank(query, ranked.slice(0, 20));
    } else
      throw Object.assign(new Error(`Estratégia desconhecida: ${strategy}`), {
        code: "INVALID_STRATEGY",
      });
    return ranked.slice(0, k);
  }
}

export function recallAtK(rankedIds, relevantIds, k) {
  if (!relevantIds.size) return 0;
  const top = rankedIds.slice(0, k);
  return top.filter((id) => relevantIds.has(id)).length / relevantIds.size;
}
export function precisionAtK(rankedIds, relevantIds, k) {
  if (!k) return 0;
  const top = rankedIds.slice(0, k);
  return top.filter((id) => relevantIds.has(id)).length / k;
}
