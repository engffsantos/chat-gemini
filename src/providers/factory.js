import { FakeProvider } from "./fake.js";
import { GeminiProvider } from "./gemini.js";
import { OpenAiProvider, AnthropicProvider, OllamaProvider } from "./http-providers.js";
import { validateModelSelection } from "./catalog.js";

// Fábrica de provedores (W11): reais só com habilitação explícita validada em
// config; fallback só com provedores também habilitados/configurados.
export function createProvider(config, name = config.provider) {
  const maxOutputTokens = config.maxOutputTokens;
  if (name === "fake") return new FakeProvider();
  if (name === "gemini") {
    validateModelSelection("gemini", config.model, { allowedModels: config.allowedModels });
    return new GeminiProvider({ apiKey: config.apiKey, model: config.model, maxOutputTokens });
  }
  if (name === "openai") {
    validateModelSelection("openai", config.openaiModel, { allowedModels: config.allowedModels });
    return new OpenAiProvider({
      apiKey: config.openaiApiKey,
      model: config.openaiModel,
      baseUrl: config.openaiBaseUrl,
      maxOutputTokens,
      enabled: config.enableRealProviders,
      allowCustomBaseUrl: config.allowCustomProviderUrl,
    });
  }
  if (name === "anthropic") {
    validateModelSelection("anthropic", config.anthropicModel, {
      allowedModels: config.allowedModels,
    });
    return new AnthropicProvider({
      apiKey: config.anthropicApiKey,
      model: config.anthropicModel,
      baseUrl: config.anthropicBaseUrl,
      maxOutputTokens,
      enabled: config.enableRealProviders,
      allowCustomBaseUrl: config.allowCustomProviderUrl,
    });
  }
  if (name === "ollama") {
    validateModelSelection("ollama", config.ollamaModel, { allowedModels: config.allowedModels });
    return new OllamaProvider({
      model: config.ollamaModel,
      baseUrl: config.ollamaBaseUrl,
      allowRemote: config.ollamaAllowRemote,
      maxOutputTokens,
      enabled: config.enableOllama,
    });
  }
  throw new Error(`Provedor desconhecido: ${name}`);
}
