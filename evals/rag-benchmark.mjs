#!/usr/bin/env node
// Benchmark RAG sintético (W8/M103): corpus e consultas gerados
// deterministicamente, sem rede/custo. Compara contexto integral, BM25,
// embedding hash simulado, híbrida RRF e híbrida+reranking com
// Recall@5/Precision@5 reais sobre relevância rotulada (chunks do doc alvo)
// e latência média local. Não mede qualidade semântica de modelo real.
import { writeFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RetrievalIndex, recallAtK, precisionAtK } from "../src/services/retrieval.js";

const TOPICS = [
  ["estoque", "inventário almoxarifado prateleira contagem reposição"],
  ["faturamento", "nota fiscal boleto cobrança vencimento pagamento"],
  ["entrega", "transportadora rota prazo frete rastreamento"],
  ["suporte", "chamado atendimento técnico reparo garantia"],
  ["contrato", "cláusula vigência assinatura rescisão multa"],
  ["treinamento", "curso turma instrutor certificado material"],
  ["segurança", "senha acesso permissão auditoria bloqueio"],
  ["relatório", "indicador gráfico exportação período análise"],
  ["cadastro", "cliente endereço telefone documento registro"],
  ["produção", "máquina turno peça qualidade inspeção"],
];

export function buildCorpus() {
  const documents = [];
  const queries = [];
  let n = 0;
  for (const [topic, vocab] of TOPICS) {
    for (let i = 0; i < 6; i++) {
      n += 1;
      const code = `${topic}-${i}`;
      const marker = `marcador${topic}${i}`;
      const filler = Array.from(
        { length: 4 },
        (_, j) =>
          `Seção ${j + 1} de ${code}: detalhes de ${topic} envolvendo ${vocab}, ` +
          `com registro ${marker} e conferência periódica pela equipe responsável local.`,
      );
      const text = [
        `Documento sintético ${code} sobre ${topic}. Termos: ${vocab}. Registro ${marker}.`,
        `Procedimento ${code}: verificar ${vocab.split(" ")[i % 5]} antes de registrar ${topic} (${marker}).`,
        `Valor de referência ${code}: ${100 + n} unidades fictícias para ${topic} (${marker}).`,
        ...filler,
        `Observação geral: prazos e responsáveis variam conforme a unidade.`,
      ].join("\n");
      documents.push({
        id: `doc-${code}`,
        name: `${code}.txt`,
        version: 1,
        sha256: `synthetic-${code}`,
        source: "corpus sintético do benchmark",
        text,
      });
      queries.push({
        query: `Qual o valor de referência ${marker} em ${topic}?`,
        relevantDoc: `doc-${code}`,
      });
    }
  }
  return { documents, queries };
}

export function runBenchmark() {
  const { documents, queries } = buildCorpus();
  const index = new RetrievalIndex();
  index.reindex(documents);
  const chunksByDoc = new Map();
  for (const c of index.chunks) {
    if (!chunksByDoc.has(c.docId)) chunksByDoc.set(c.docId, new Set());
    chunksByDoc.get(c.docId).add(c.chunkId);
  }
  const strategies = ["integral", "bm25", "embedding", "hybrid", "hybrid-rerank"];
  const results = {};
  for (const strategy of strategies) {
    let recall = 0;
    let precision = 0;
    let chars = 0;
    const start = performance.now();
    for (const q of queries) {
      const ranked = index.search(q.query, { k: 5, strategy });
      const ids = ranked.map((r) => r.chunk.chunkId);
      const relevant = chunksByDoc.get(q.relevantDoc);
      // Integral envia tudo: recall cheio por construção, precision/custo ruins.
      const metricK = strategy === "integral" ? ids.length : 5;
      recall += recallAtK(ids, relevant, metricK);
      precision += precisionAtK(ids, relevant, metricK);
      chars += ranked.reduce((a, r) => a + r.chunk.text.length, 0);
    }
    const elapsed = performance.now() - start;
    results[strategy] = {
      metricK: strategy === "integral" ? "full" : 5,
      recall: +(recall / queries.length).toFixed(4),
      precision: +(precision / queries.length).toFixed(4),
      avgContextChars: Math.round(chars / queries.length),
      avgLatencyMs: +(elapsed / queries.length).toFixed(3),
    };
  }
  // Consultas "difíceis" (B9): sem o marcador único, só vocabulário do tema
  // compartilhado por 6 documentos — mede separação real, não casamento de ID.
  let hardHits = 0;
  for (const [topic, vocab] of TOPICS) {
    const ranked = index.search(`valor de referência ${vocab.split(" ")[0]}`, { k: 5 });
    if (ranked.some((r) => r.chunk.docId.startsWith(`doc-${topic}-`))) hardHits += 1;
  }
  return {
    generatedAt: new Date().toISOString(),
    corpus: { documents: documents.length, chunks: index.chunks.length, queries: queries.length },
    note: "Corpus sintético; embedding é hash determinístico simulado, não modelo semântico.",
    limitations: [
      "Consultas principais contêm marcador único do documento alvo: BM25 é favorecido por construção e recall=1 NÃO generaliza para corpus real.",
      "Corpus pequeno (60 docs), vocabulário controlado, sem sinônimos/typos/multilíngue; latência é local e indicativa.",
      "Não mede qualidade de resposta, groundedness nem modelo semântico real (D8).",
      "Decisão BM25-padrão vale para este escopo local; reavaliar com corpus real rotulado antes de produção.",
    ],
    hardQueries: {
      description: "sem marcador único; acerto = algum doc do tema no top-5",
      topics: TOPICS.length,
      topicHitRate: +(hardHits / TOPICS.length).toFixed(4),
    },
    results,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const report = runBenchmark();
  console.log(JSON.stringify(report, null, 2));
  if (process.argv.includes("--write")) {
    const dir = path.dirname(fileURLToPath(import.meta.url));
    const out = path.join(dir, "../docs/engineering/evidence/rag-benchmark.json");
    writeFileSync(out, JSON.stringify(report, null, 2) + "\n");
    console.log(`Evidência gravada em ${out}`);
  }
}
