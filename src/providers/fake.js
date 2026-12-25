import { estimateTokens } from "../services/prompt.js";

// Provedor fake determinístico: sem rede, sem custo, sem credenciais.
// Responde citando o trecho do contexto que contém termos da pergunta;
// sem correspondência, abstém-se (comportamento verificável em testes/Evals).
// Retenção (M6): calls guarda só metadados (contagens), nunca conteúdo, e
// com teto — o fake não vira cópia oculta das conversas excluídas.
const MAX_CALL_METADATA = 100;
export class FakeProvider {
  constructor() {
    this.name = "fake";
    this.model = "fake-deterministic-v1";
    this.calls = [];
    this.callCount = 0;
  }

  async generate({ systemInstruction, messages, signal, maxOutputTokens, model }) {
    if (signal?.aborted) throw Object.assign(new Error("aborted"), { code: "ABORTED" });
    if (model && model !== this.model)
      throw Object.assign(new Error("MODEL_MISMATCH"), { code: "MODEL_MISMATCH" });
    this.callCount += 1;
    this.calls.push({
      messageCount: messages.length,
      systemChars: String(systemInstruction ?? "").length,
      maxOutputTokens: maxOutputTokens ?? null,
    });
    if (this.calls.length > MAX_CALL_METADATA)
      this.calls.splice(0, this.calls.length - MAX_CALL_METADATA);
    const last = messages[messages.length - 1]?.text ?? "";
    const question = (last.match(/<pergunta>\n([\s\S]*?)\n<\/pergunta>/)?.[1] ?? last).trim();
    const docs = [...last.matchAll(/<documento nome="([^"]+)"[^>]*>\n([\s\S]*?)\n<\/documento>/g)];
    const historyText = messages
      .slice(0, -1)
      .filter((m) => m.role === "user")
      .map((m) => m.text)
      .join(" ");
    const tokenize = (s) =>
      s
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length > 3);
    const questionTerms = tokenize(question);
    const terms = [...tokenize(historyText), ...questionTerms];
    let best = null;
    for (const [, name, text] of docs) {
      for (const line of text.split("\n")) {
        const norm = line
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "");
        const score = terms.filter((t) => norm.includes(t)).length;
        const questionHits = questionTerms.filter((t) => norm.includes(t)).length;
        // Exige termo da pergunta atual + ao menos 2 coincidências no total:
        // termo genérico isolado não é evidência, e histórico não responde
        // pergunta sem relação.
        if (questionHits >= 1 && score >= 2 && (!best || score > best.score))
          best = { name, line: line.trim(), score };
      }
    }
    let text = best
      ? `Segundo o material de contexto (${best.name}): ${best.line}`
      : "Não encontrei essa informação no material de contexto.";
    // Respeita o teto de saída do agente/config (M4), como os reais.
    if (Number.isInteger(maxOutputTokens) && maxOutputTokens > 0)
      text = text.slice(0, maxOutputTokens * 4);
    return {
      text,
      finishReason: "STOP",
      usage: {
        inputTokens: estimateTokens(systemInstruction + messages.map((m) => m.text).join("")),
        outputTokens: estimateTokens(text),
        estimated: true,
      },
      providerModel: "fake-deterministic-v1",
    };
  }
}
