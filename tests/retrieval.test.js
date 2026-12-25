import test from "node:test";
import assert from "node:assert/strict";
import {
  RetrievalIndex,
  chunkDocument,
  embed,
  recallAtK,
  precisionAtK,
} from "../src/services/retrieval.js";
import { runBenchmark } from "../evals/rag-benchmark.mjs";

const doc = (id, text) => ({
  id,
  name: `${id}.txt`,
  version: 1,
  sha256: `hash-${id}`,
  source: "teste",
  text,
});

test("W8 chunking: offsets, hash, unicode, vazio e texto longo com overlap", () => {
  assert.deepEqual(chunkDocument(doc("vazio", "  \n ")), []);
  const text = "Ação e reação: preço válido.\n" + "linha de tabela | valor | 10\n".repeat(60);
  const chunks = chunkDocument(doc("guia", text), { maxChars: 300, overlap: 50 });
  assert.ok(chunks.length > 1);
  for (const c of chunks) {
    assert.match(c.chunkSha256, /^[a-f0-9]{64}$/);
    assert.ok(c.end > c.start && c.tokens > 0);
    assert.ok(c.text.length <= 350);
  }
  assert.equal(chunks[0].start, 0);
});

test("W8 BM25 encontra relevante e ACL filtra antes de pontuar", () => {
  const index = new RetrievalIndex();
  index.reindex([
    doc("publico", "Horário de atendimento: segunda a sexta, das 9h às 17h."),
    doc("privado", "CANARIO_RAG horário secreto de atendimento interno reservado."),
    doc("outro", "Receita de bolo de chocolate com cobertura."),
  ]);
  const all = index.search("horário atendimento", { k: 5 });
  assert.ok(all.length >= 2);
  const filtered = index.search("horário atendimento", {
    k: 5,
    allowedDocIds: new Set(["publico", "outro"]),
  });
  assert.ok(!JSON.stringify(filtered).includes("CANARIO_RAG"));
  assert.equal(filtered[0].chunk.docId, "publico");
  assert.deepEqual(index.search("xilofone inexistente", { k: 5 }), []);
});

test("W8 embeddings determinísticos, mistura rejeitada, híbrida e reranking", () => {
  assert.deepEqual(embed("preço do item"), embed("preço do item"));
  assert.equal(embed("preço").length, 64);
  assert.throws(
    () => embed("x", { dim: 128 }),
    (e) => e.code === "EMBEDDING_MISMATCH",
  );
  assert.throws(() => new RetrievalIndex({ embeddingModel: "outro" }), /mistura/);
  const index = new RetrievalIndex();
  index.reindex([
    doc("a", "Prazo de troca: 7 dias corridos com nota fiscal."),
    doc("b", "Horário de atendimento em dias úteis."),
  ]);
  for (const strategy of ["embedding", "hybrid", "hybrid-rerank", "integral"]) {
    const ranked = index.search("prazo troca nota", { k: 2, strategy });
    assert.ok(ranked.length >= 1, strategy);
  }
  assert.throws(() => index.search("x", { strategy: "magica" }), /desconhecida/);
});

test("W8 exclusão remove do índice e reindexação é consistente", () => {
  const index = new RetrievalIndex();
  index.reindex([doc("a", "Termo único zimbório presente."), doc("b", "Outro conteúdo comum.")]);
  assert.equal(index.search("zimbório")[0].chunk.docId, "a");
  index.removeDocument("a");
  assert.deepEqual(index.search("zimbório"), []);
  index.reindex([doc("c", "Novo documento com zimbório atualizado.")]);
  assert.equal(index.search("zimbório")[0].chunk.docId, "c");
  assert.equal(index.search("comum").length, 0, "reindex substitui o índice inteiro");
});

test("W8 benchmark sintético: BM25 supera integral em precisão/custo", () => {
  const report = runBenchmark();
  assert.equal(report.corpus.documents, 60);
  assert.equal(report.corpus.queries, 60);
  const { integral, bm25, embedding, hybrid } = report.results;
  assert.equal(bm25.recall, 1);
  assert.ok(bm25.precision > integral.precision * 10);
  assert.ok(bm25.avgContextChars < integral.avgContextChars / 10);
  // Sem benefício mensurável no corpus: não são o padrão (registrado no log).
  assert.ok(embedding.recall < bm25.recall);
  assert.ok(hybrid.recall < bm25.recall);
  assert.equal(recallAtK(["a", "b"], new Set(["a", "c"]), 2), 0.5);
  assert.equal(precisionAtK(["a", "b"], new Set(["a", "c"]), 2), 0.5);
});
