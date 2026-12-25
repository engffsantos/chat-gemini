// Adaptadores HTTP OpenAI/Anthropic/Ollama (W11/H19) atrás do gateway.
// DESABILITADOS por padrão: generate() falha fechado sem tocar a rede até
// enabled=true explícito (config exige ENABLE_REAL_PROVIDERS/ENABLE_OLLAMA,
// chave/modelo e orçamento). Testes usam HTTP mock local; zero chamada real.
const fail = (code, message) => Object.assign(new Error(message), { code });
const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1"]);
const OFFICIAL_HOSTS = { openai: "api.openai.com", anthropic: "api.anthropic.com" };
const MAX_RESPONSE_BYTES = 1_000_000;

function isPrivateIpv4(a, b) {
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254) ||
    a >= 224
  );
}

function isPrivateHost(host) {
  const h = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (LOOPBACK.has(h)) return false;
  if (h === "metadata.google.internal" || h.endsWith(".local") || h.endsWith(".internal"))
    return true;
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (m) return isPrivateIpv4(Number(m[1]), Number(m[2]));
  // R9: só IPv6 literal (contém ":") usa heurística fc/fd/fe80 — domínio
  // legítimo "fc.exemplo.com" não é mais bloqueado.
  if (h.includes(":")) {
    // IPv4-mapped ::ffff:a.b.c.d ou forma normalizada ::ffff:7f00:1.
    const mapped = h.match(/^::ffff:(\d+)\.(\d+)\./);
    if (mapped) return isPrivateIpv4(Number(mapped[1]), Number(mapped[2]));
    const mappedHex = h.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (mappedHex) {
      const hi = parseInt(mappedHex[1], 16);
      return isPrivateIpv4(hi >> 8, hi & 0xff);
    }
    return (
      h === "::" ||
      /^f[cd]/.test(h) || // unique-local fc00::/7
      /^fe[89ab]/.test(h) // link-local fe80::/10
    );
  }
  return false;
}

const bareHost = (url) => url.hostname.toLowerCase().replace(/^\[|\]$/g, "");

// Validação anti-SSRF da baseUrl (M8): oficial exige HTTPS no host oficial;
// URL customizada exige opt-in explícito, HTTPS (ou HTTP só loopback, p/
// mock local) e nunca rede privada/metadados. Credencial na URL é proibida
// (chave vai no header e não pode vazar por redirect/log).
export function validateProviderBaseUrl(name, baseUrl, { allowCustomBaseUrl = false } = {}) {
  let url;
  try {
    url = new URL(baseUrl);
  } catch {
    throw fail("PROVIDER_URL_DENIED", `Base URL inválida para ${name}.`);
  }
  if (url.username || url.password)
    throw fail("PROVIDER_URL_DENIED", "Base URL com credencial embutida é proibida.");
  const host = bareHost(url);
  if (OFFICIAL_HOSTS[name] && host === OFFICIAL_HOSTS[name]) {
    if (url.protocol !== "https:")
      throw fail("PROVIDER_URL_DENIED", `${name} exige HTTPS no endpoint oficial.`);
    return url;
  }
  if (!allowCustomBaseUrl)
    throw fail(
      "PROVIDER_URL_DENIED",
      `Endpoint customizado para ${name} exige ALLOW_CUSTOM_PROVIDER_URL=true explícito.`,
    );
  const loopback = LOOPBACK.has(host);
  if (url.protocol !== "https:" && !(loopback && url.protocol === "http:"))
    throw fail("PROVIDER_URL_DENIED", "Endpoint customizado exige HTTPS (HTTP só em loopback).");
  if (!loopback && isPrivateHost(host))
    throw fail("PROVIDER_URL_DENIED", "Endpoint em rede privada/metadados é proibido (SSRF).");
  return url;
}

function mapStatus(status) {
  if (status === 429) return "QUOTA";
  if (status >= 500) return "UPSTREAM";
  return "PROVIDER_ERROR";
}

class HttpProvider {
  constructor({
    name,
    baseUrl,
    apiKey,
    model,
    maxOutputTokens,
    enabled = false,
    fetchImpl,
    allowCustomBaseUrl = false,
    maxResponseBytes = MAX_RESPONSE_BYTES,
  }) {
    this.name = name;
    validateProviderBaseUrl(name, baseUrl, { allowCustomBaseUrl });
    this.maxResponseBytes = maxResponseBytes;
    this.baseUrl = String(baseUrl).replace(/\/$/, "");
    this.apiKey = apiKey ?? null;
    this.model = model;
    this.maxOutputTokens = maxOutputTokens ?? 1024;
    this.enabled = enabled === true;
    this.fetchImpl = fetchImpl ?? fetch;
  }

  async request(path, { headers = {}, body, signal }) {
    if (!this.enabled)
      throw fail("PROVIDER_DISABLED", `Provedor ${this.name} desabilitado por padrão.`);
    let response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(body),
        signal,
        // Redirect nunca é seguido: chave/headers não vazam para outro host
        // e endpoint loopback não vira trampolim SSRF (M8).
        redirect: "error",
      });
    } catch (error) {
      if (error?.name === "AbortError" || signal?.aborted) throw fail("ABORTED", "ABORTED");
      throw fail("UPSTREAM", "UPSTREAM");
    }
    if (!response.ok) {
      const retryAfter = Number(response.headers?.get?.("retry-after"));
      throw Object.assign(new Error(mapStatus(response.status)), {
        code: mapStatus(response.status),
        retryAfterMs: Number.isFinite(retryAfter) ? retryAfter * 1000 : undefined,
      });
    }
    return this.#readJsonCapped(response);
  }

  // Cap de bytes da resposta (M8): lê em fluxo e aborta acima do teto.
  async #readJsonCapped(response) {
    const declared = Number(response.headers?.get?.("content-length"));
    if (Number.isFinite(declared) && declared > this.maxResponseBytes)
      throw fail("PROVIDER_ERROR", "Resposta do provedor excede o tamanho máximo.");
    let text;
    if (response.body?.getReader) {
      const reader = response.body.getReader();
      const chunks = [];
      let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > this.maxResponseBytes) {
          await reader.cancel().catch(() => {});
          throw fail("PROVIDER_ERROR", "Resposta do provedor excede o tamanho máximo.");
        }
        chunks.push(value);
      }
      text = Buffer.concat(chunks).toString("utf-8");
    } else {
      text = await response.text();
      if (Buffer.byteLength(text, "utf-8") > this.maxResponseBytes)
        throw fail("PROVIDER_ERROR", "Resposta do provedor excede o tamanho máximo.");
    }
    try {
      return JSON.parse(text);
    } catch {
      throw fail("PROVIDER_ERROR", "Resposta do provedor não é JSON válido.");
    }
  }

  // Teto efetivo (M4): min(pedido do agente, teto configurado).
  effectiveMaxTokens(requested) {
    return Number.isInteger(requested) && requested > 0
      ? Math.min(requested, this.maxOutputTokens)
      : this.maxOutputTokens;
  }

  // Modelo do agente é restrição, não troca silenciosa (B5): divergiu do
  // modelo configurado/allowlist, falha fechado.
  assertModel(requested) {
    if (requested && requested !== this.model)
      throw fail(
        "MODEL_MISMATCH",
        `Agente pede modelo '${requested}', mas o provedor está configurado com '${this.model}'.`,
      );
  }
}

const toOpenAiMessages = (systemInstruction, messages) => [
  { role: "system", content: systemInstruction },
  ...messages.map((m) => ({
    role: m.role === "model" ? "assistant" : "user",
    content: m.text,
  })),
];

export class OpenAiProvider extends HttpProvider {
  constructor(opts) {
    super({ name: "openai", baseUrl: opts.baseUrl ?? "https://api.openai.com", ...opts });
  }
  async generate({ systemInstruction, messages, signal, maxOutputTokens, temperature, model }) {
    this.assertModel(model);
    const data = await this.request("/v1/chat/completions", {
      headers: { authorization: `Bearer ${this.apiKey}` },
      body: {
        model: this.model,
        messages: toOpenAiMessages(systemInstruction, messages),
        max_tokens: this.effectiveMaxTokens(maxOutputTokens),
        ...(typeof temperature === "number" ? { temperature } : {}),
      },
      signal,
    });
    return {
      text: data.choices?.[0]?.message?.content ?? "",
      finishReason: data.choices?.[0]?.finish_reason ?? "UNKNOWN",
      usage: {
        inputTokens: data.usage?.prompt_tokens ?? null,
        outputTokens: data.usage?.completion_tokens ?? null,
        estimated: data.usage === undefined,
      },
      providerModel: data.model ?? this.model,
    };
  }
}

export class AnthropicProvider extends HttpProvider {
  constructor(opts) {
    super({ name: "anthropic", baseUrl: opts.baseUrl ?? "https://api.anthropic.com", ...opts });
  }
  async generate({ systemInstruction, messages, signal, maxOutputTokens, temperature, model }) {
    this.assertModel(model);
    // Anthropic exige papéis alternados começando em user (B6): funde
    // consecutivos do mesmo papel e descarta assistant inicial órfão.
    const merged = [];
    for (const m of messages) {
      const role = m.role === "model" ? "assistant" : "user";
      if (!merged.length && role === "assistant") continue;
      if (merged.at(-1)?.role === role) merged.at(-1).content += `\n\n${m.text}`;
      else merged.push({ role, content: m.text });
    }
    if (!merged.length) merged.push({ role: "user", content: "" });
    const data = await this.request("/v1/messages", {
      headers: { "x-api-key": this.apiKey, "anthropic-version": "2023-06-01" },
      body: {
        model: this.model,
        system: systemInstruction,
        max_tokens: this.effectiveMaxTokens(maxOutputTokens),
        ...(typeof temperature === "number" ? { temperature } : {}),
        messages: merged,
      },
      signal,
    });
    const text = (data.content ?? [])
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("");
    return {
      text,
      finishReason: data.stop_reason ?? "UNKNOWN",
      usage: {
        inputTokens: data.usage?.input_tokens ?? null,
        outputTokens: data.usage?.output_tokens ?? null,
        estimated: data.usage === undefined,
      },
      providerModel: data.model ?? this.model,
    };
  }
}

export class OllamaProvider extends HttpProvider {
  constructor(opts) {
    const baseUrl = opts.baseUrl ?? "http://127.0.0.1:11434";
    let url;
    try {
      url = new URL(baseUrl);
    } catch {
      throw fail("OLLAMA_ENDPOINT_DENIED", "Endpoint Ollama inválido.");
    }
    if (url.username || url.password)
      throw fail("OLLAMA_ENDPOINT_DENIED", "Endpoint Ollama com credencial embutida é proibido.");
    const host = bareHost(url);
    if (!LOOPBACK.has(host)) {
      // Remoto (M8): opt-in + HTTPS + fora de rede privada/metadados.
      if (opts.allowRemote !== true)
        throw fail(
          "OLLAMA_ENDPOINT_DENIED",
          "Endpoint Ollama fora de loopback exige opt-in explícito (allowlist).",
        );
      if (url.protocol !== "https:")
        throw fail("OLLAMA_ENDPOINT_DENIED", "Endpoint Ollama remoto exige HTTPS.");
      if (isPrivateHost(host))
        throw fail("OLLAMA_ENDPOINT_DENIED", "Endpoint Ollama em rede privada é proibido (SSRF).");
    }
    super({ name: "ollama", baseUrl, allowCustomBaseUrl: true, ...opts });
  }
  async generate({ systemInstruction, messages, signal, maxOutputTokens, temperature, model }) {
    this.assertModel(model);
    const data = await this.request("/api/chat", {
      body: {
        model: this.model,
        stream: false,
        messages: toOpenAiMessages(systemInstruction, messages),
        options: {
          num_predict: this.effectiveMaxTokens(maxOutputTokens),
          ...(typeof temperature === "number" ? { temperature } : {}),
        },
      },
      signal,
    });
    return {
      text: data.message?.content ?? "",
      finishReason: data.done_reason ?? "STOP",
      usage: {
        inputTokens: data.prompt_eval_count ?? null,
        outputTokens: data.eval_count ?? null,
        estimated: data.prompt_eval_count === undefined,
      },
      providerModel: data.model ?? this.model,
    };
  }
}
