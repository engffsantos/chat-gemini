// Catálogo de modelos/provedores (W11/M84): registro local revisável.
// Preço desconhecido => custo null e uso pago bloqueado por orçamento de
// tokens (fail-closed); nenhum preço é inventado. Provedores reais ficam
// desabilitados por padrão (D2 aberto, orçamento zero).
export const MODEL_CATALOG = [
  {
    provider: "fake",
    model: "fake-deterministic-v1",
    status: "active",
    capabilities: ["chat"],
    contextTokens: null,
    pricePer1kInput: 0,
    pricePer1kOutput: 0,
    currency: "USD",
    privacy: "local, sem rede",
    reviewedAt: "2026-12-25",
  },
  {
    provider: "gemini",
    model: null, // ID GA explícito obrigatório via GEMINI_MODEL
    status: "opt-in",
    capabilities: ["chat"],
    contextTokens: null,
    pricePer1kInput: null,
    pricePer1kOutput: null,
    currency: null,
    privacy: "dados enviados ao Google conforme tier/termos; validar antes de uso real",
    reviewedAt: "2026-12-25",
  },
  {
    provider: "openai",
    model: null,
    status: "disabled-by-default",
    capabilities: ["chat"],
    contextTokens: null,
    pricePer1kInput: null,
    pricePer1kOutput: null,
    currency: null,
    privacy: "dados enviados à OpenAI; exige aprovação de dados/custo (D2/D4)",
    reviewedAt: "2026-12-25",
  },
  {
    provider: "anthropic",
    model: null,
    status: "disabled-by-default",
    capabilities: ["chat"],
    contextTokens: null,
    pricePer1kInput: null,
    pricePer1kOutput: null,
    currency: null,
    privacy: "dados enviados à Anthropic; exige aprovação de dados/custo (D2/D4)",
    reviewedAt: "2026-12-25",
  },
  {
    provider: "ollama",
    model: null,
    status: "disabled-by-default",
    capabilities: ["chat"],
    contextTokens: null,
    pricePer1kInput: 0,
    pricePer1kOutput: 0,
    currency: "USD",
    privacy: "local se endpoint loopback; hardware/benchmark separados",
    reviewedAt: "2026-12-25",
  },
];

export function catalogEntry(provider) {
  return MODEL_CATALOG.find((e) => e.provider === provider) ?? null;
}

// Modelo real desconhecido é bloqueado (B6/M84/M95): além de ID explícito,
// o operador precisa incluí-lo na allowlist de configuração (ALLOWED_MODELS).
// Sem allowlist, nenhum modelo real passa — fail-closed, sem troca silenciosa.
export function validateModelSelection(provider, model, { allowedModels } = {}) {
  const entry = catalogEntry(provider);
  if (!entry)
    throw Object.assign(new Error(`Provedor fora do catálogo: ${provider}`), {
      code: "MODEL_NOT_IN_CATALOG",
    });
  if (provider !== "fake" && !model)
    throw Object.assign(new Error(`Modelo explícito obrigatório para ${provider}.`), {
      code: "MODEL_REQUIRED",
    });
  if (/preview|deprecated/i.test(model ?? "") && provider !== "fake")
    throw Object.assign(
      new Error("Modelo preview/descontinuado bloqueado; use modelo GA (sem opt-in, R1)."),
      {
        code: "MODEL_BLOCKED",
      },
    );
  if (provider !== "fake" && !(allowedModels ?? []).includes(model))
    throw Object.assign(
      new Error(
        `Modelo '${model}' fora da allowlist ALLOWED_MODELS; ` +
          "inclua-o explicitamente após revisar custo/privacidade.",
      ),
      { code: "MODEL_NOT_IN_CATALOG" },
    );
  return entry;
}

export function estimateCost(provider, usage) {
  const entry = catalogEntry(provider);
  if (!entry || entry.pricePer1kInput === null || entry.pricePer1kOutput === null) return null;
  const input = usage?.inputTokens ?? 0;
  const output = usage?.outputTokens ?? 0;
  return {
    amount: (input / 1000) * entry.pricePer1kInput + (output / 1000) * entry.pricePer1kOutput,
    currency: entry.currency,
    estimated: true,
  };
}
