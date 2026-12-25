import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LOOPBACK = new Set(["127.0.0.1", "::1", "localhost"]);

function intEnv(env, name, fallback, { min = 0 } = {}) {
  const raw = env[name];
  if (raw === undefined || raw === "") return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min)
    throw new Error(`Configuração inválida: ${name} deve ser inteiro >= ${min}.`);
  return value;
}

function validateRagStrategy(raw) {
  const value = (raw?.trim() || "bm25").toLowerCase();
  if (!["bm25", "embedding", "hybrid", "hybrid-rerank", "integral"].includes(value))
    throw new Error("Configuração inválida: RAG_STRATEGY desconhecida.");
  return value;
}

export function loadConfig(env = process.env) {
  const apiKey = env.GEMINI_API_KEY?.trim() || null;
  const provider = (env.LLM_PROVIDER?.trim() || (apiKey ? "gemini" : "fake")).toLowerCase();
  if (!["fake", "gemini", "openai", "anthropic", "ollama"].includes(provider))
    throw new Error(
      "Configuração inválida: LLM_PROVIDER deve ser fake, gemini, openai, anthropic ou ollama.",
    );
  // W11: provedores novos desabilitados por padrão, fail-closed (D2 aberto).
  const enableRealProviders = env.ENABLE_REAL_PROVIDERS === "true";
  const enableOllama = env.ENABLE_OLLAMA === "true";
  if (["openai", "anthropic"].includes(provider) && !enableRealProviders)
    throw new Error(
      `${provider} exige ENABLE_REAL_PROVIDERS=true explícito (desabilitado por padrão).`,
    );
  if (provider === "openai" && (!env.OPENAI_API_KEY?.trim() || !env.OPENAI_MODEL?.trim()))
    throw new Error("OPENAI_API_KEY e OPENAI_MODEL são obrigatórios com LLM_PROVIDER=openai.");
  if (provider === "anthropic" && (!env.ANTHROPIC_API_KEY?.trim() || !env.ANTHROPIC_MODEL?.trim()))
    throw new Error(
      "ANTHROPIC_API_KEY e ANTHROPIC_MODEL são obrigatórios com LLM_PROVIDER=anthropic.",
    );
  if (provider === "ollama" && !enableOllama)
    throw new Error("ollama exige ENABLE_OLLAMA=true explícito (desabilitado por padrão).");
  if (provider === "ollama" && !env.OLLAMA_MODEL?.trim())
    throw new Error("OLLAMA_MODEL é obrigatório com LLM_PROVIDER=ollama.");
  const fallbackProviders = (env.FALLBACK_PROVIDERS ?? "")
    .split(",")
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);
  for (const name of fallbackProviders) {
    if (!["fake", "gemini", "openai", "anthropic", "ollama"].includes(name))
      throw new Error(`FALLBACK_PROVIDERS contém provedor desconhecido: ${name}`);
    if (["openai", "anthropic"].includes(name) && !enableRealProviders)
      throw new Error("Fallback real exige ENABLE_REAL_PROVIDERS=true.");
    if (name === "ollama" && !enableOllama)
      throw new Error("Fallback ollama exige ENABLE_OLLAMA=true.");
  }
  const model = env.GEMINI_MODEL?.trim() || null;
  if (provider === "gemini") {
    if (!apiKey) throw new Error("GEMINI_API_KEY é obrigatória com LLM_PROVIDER=gemini.");
    if (!model)
      throw new Error(
        "GEMINI_MODEL é obrigatório com LLM_PROVIDER=gemini (modelo GA explícito, sem default preview).",
      );
    if (/preview/i.test(model) && env.ALLOW_PREVIEW_MODEL !== "true")
      throw new Error("Modelo preview exige ALLOW_PREVIEW_MODEL=true (opt-in explícito).");
  }
  const host = env.HOST?.trim() || "127.0.0.1";
  const accessToken = env.APP_ACCESS_TOKEN?.trim() || null;
  const adminToken = env.APP_ADMIN_TOKEN?.trim() || null;
  // Identidade (A1): só existe modo local single-user. Compartilhado/
  // multiusuário sem identidade real (OIDC, D3) é recusado, nunca simulado:
  // token compartilhado não vira admin silencioso.
  const identityMode = (env.IDENTITY_MODE?.trim() || "local-single-user").toLowerCase();
  if (identityMode !== "local-single-user")
    throw new Error(
      "IDENTITY_MODE compartilhado/multiusuário exige identidade real (OIDC, decisão D3); " +
        "não implementado — recusado em vez de simular papéis.",
    );
  for (const [name, token] of [
    ["APP_ACCESS_TOKEN", accessToken],
    ["APP_ADMIN_TOKEN", adminToken],
  ])
    if (token && token.length < 32)
      throw new Error(`${name} deve ter ao menos 32 caracteres (gere um token aleatório).`);
  if (accessToken && adminToken && accessToken === adminToken)
    throw new Error("APP_ADMIN_TOKEN deve ser diferente de APP_ACCESS_TOKEN.");
  if (!LOOPBACK.has(host) && !accessToken)
    throw new Error(
      "HOST fora de loopback exige APP_ACCESS_TOKEN (modo local sem login só em 127.0.0.1).",
    );
  if (!LOOPBACK.has(host) && !adminToken)
    throw new Error(
      "HOST fora de loopback exige APP_ADMIN_TOKEN separado: token de acesso compartilhado " +
        "não concede admin (A1).",
    );
  if (!LOOPBACK.has(host) && env.COOKIE_SECURE !== "true" && env.ALLOW_INSECURE_HTTP !== "true")
    throw new Error(
      "HOST fora de loopback exige COOKIE_SECURE=true (HTTPS) ou ALLOW_INSECURE_HTTP=true explícito.",
    );
  return {
    rootDir: ROOT_DIR,
    contextDir: env.CONTEXT_DIR ? path.resolve(env.CONTEXT_DIR) : path.join(ROOT_DIR, "context"),
    host,
    port: intEnv(env, "PORT", 3000, { min: 0 }),
    provider,
    apiKey,
    model,
    accessToken,
    adminToken,
    identityMode,
    cookieSecure: env.COOKIE_SECURE === "true",
    allowedHosts: (env.ALLOWED_HOSTS ?? "")
      .split(",")
      .map((h) => h.trim())
      .filter(Boolean),
    sessionTtlMs: intEnv(env, "SESSION_TTL_MS", 30 * 60 * 1000, { min: 1000 }),
    maxSessions: intEnv(env, "MAX_SESSIONS", 100, { min: 1 }),
    maxMessageChars: intEnv(env, "MAX_MESSAGE_CHARS", 4000, { min: 1 }),
    maxContextBytes: intEnv(env, "MAX_CONTEXT_BYTES", 64 * 1024, { min: 1 }),
    maxOutputTokens: intEnv(env, "MAX_OUTPUT_TOKENS", 1024, { min: 1 }),
    maxTokensPerDay: intEnv(env, "MAX_TOKENS_PER_DAY", 0),
    rateLimitPerMinute: intEnv(env, "RATE_LIMIT_PER_MINUTE", 30, { min: 1 }),
    maxConcurrent: intEnv(env, "MAX_CONCURRENT", 4, { min: 1 }),
    llmTimeoutMs: intEnv(env, "LLM_TIMEOUT_MS", 30_000, { min: 100 }),
    // W8: BM25 é o padrão pelo benchmark local; demais estratégias opt-in.
    ragStrategy: validateRagStrategy(env.RAG_STRATEGY),
    ragTopK: Math.min(intEnv(env, "RAG_TOP_K", 5, { min: 1 }), 20),
    enableRealProviders,
    enableOllama,
    openaiApiKey: env.OPENAI_API_KEY?.trim() || null,
    openaiModel: env.OPENAI_MODEL?.trim() || null,
    openaiBaseUrl: env.OPENAI_BASE_URL?.trim() || undefined,
    anthropicApiKey: env.ANTHROPIC_API_KEY?.trim() || null,
    anthropicModel: env.ANTHROPIC_MODEL?.trim() || null,
    anthropicBaseUrl: env.ANTHROPIC_BASE_URL?.trim() || undefined,
    ollamaModel: env.OLLAMA_MODEL?.trim() || null,
    ollamaBaseUrl: env.OLLAMA_BASE_URL?.trim() || undefined,
    ollamaAllowRemote: env.OLLAMA_ALLOW_REMOTE === "true",
    fallbackProviders,
    maxRetries: Math.min(intEnv(env, "LLM_MAX_RETRIES", 0), 3),
    // Allowlist explícita de modelos reais (B6): sem ela, modelo real é
    // bloqueado mesmo com chave/modelo configurados.
    allowedModels: (env.ALLOWED_MODELS ?? "")
      .split(",")
      .map((m) => m.trim())
      .filter(Boolean),
    allowCustomProviderUrl: env.ALLOW_CUSTOM_PROVIDER_URL === "true",
  };
}
