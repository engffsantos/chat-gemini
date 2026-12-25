// Adaptador Gemini: SDK encapsulado, import dinâmico (testes não carregam o SDK),
// erros tipados sem vazar detalhes do provedor. Nunca chamado nos testes.
export class GeminiProvider {
  constructor({ apiKey, model, maxOutputTokens }) {
    this.name = "gemini";
    this.apiKey = apiKey;
    this.model = model;
    this.maxOutputTokens = maxOutputTokens;
    this.client = null;
  }

  async #client() {
    if (!this.client) {
      const { GoogleGenAI } = await import("@google/genai");
      this.client = new GoogleGenAI({ apiKey: this.apiKey });
    }
    return this.client;
  }

  async generate({ systemInstruction, messages, signal, maxOutputTokens, temperature, model }) {
    // Modelo do agente é restrição (B5); teto efetivo é min(agente, config) (M4).
    if (model && model !== this.model)
      throw Object.assign(new Error("MODEL_MISMATCH"), { code: "MODEL_MISMATCH" });
    const effectiveMax =
      Number.isInteger(maxOutputTokens) && maxOutputTokens > 0
        ? Math.min(maxOutputTokens, this.maxOutputTokens ?? maxOutputTokens)
        : this.maxOutputTokens;
    const ai = await this.#client();
    try {
      const response = await ai.models.generateContent({
        model: this.model,
        contents: messages.map((m) => ({
          role: m.role === "model" ? "model" : "user",
          parts: [{ text: m.text }],
        })),
        config: {
          systemInstruction,
          maxOutputTokens: effectiveMax,
          ...(typeof temperature === "number" ? { temperature } : {}),
          abortSignal: signal,
        },
      });
      const usage = response.usageMetadata ?? {};
      return {
        text: response.text ?? "",
        finishReason: response.candidates?.[0]?.finishReason ?? "UNKNOWN",
        usage: {
          inputTokens: usage.promptTokenCount ?? null,
          outputTokens: usage.candidatesTokenCount ?? null,
          estimated: usage.promptTokenCount === undefined,
        },
        providerModel: this.model,
      };
    } catch (error) {
      const status = error?.status ?? error?.response?.status;
      const code = status === 429 ? "QUOTA" : status >= 500 ? "UPSTREAM" : "PROVIDER_ERROR";
      throw Object.assign(new Error(code), { code, cause: undefined });
    }
  }
}
