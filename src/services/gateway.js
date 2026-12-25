import { estimateTokens } from "./prompt.js";
import { checkInput } from "./policy.js";

// Gateway de inferência: timeout, concorrência global, ledger de tokens com
// reserva prévia e orçamento diário fail-closed para provedor real, retry
// limitado só em erro transitório, circuit breaker por provedor, fallback
// somente para provedores pré-autorizados e ferramentas negadas por padrão
// (W11/M50/M85/M86/M87). Fake não consome orçamento.
const TRANSIENT = new Set(["QUOTA", "UPSTREAM", "TIMEOUT"]);
// Elegíveis a fallback (M9): inclui circuito aberto do primário.
const FALLBACK_ELIGIBLE = new Set([...TRANSIENT, "CIRCUIT_OPEN"]);
const coded = (code) => Object.assign(new Error(code), { code });

// Apenas fake e Ollama comprovadamente em loopback são locais. O mesmo
// critério governa orçamento e barreira de PII em cada tentativa.
function isLocalProvider(provider) {
  if (provider.name === "fake") return true;
  if (provider.name !== "ollama") return false;
  try {
    const host = new URL(provider.baseUrl ?? "http://127.0.0.1:11434").hostname
      .toLowerCase()
      .replace(/^\[|\]$/g, "");
    return ["127.0.0.1", "::1", "localhost"].includes(host);
  } catch {
    return false;
  }
}

export class LlmGateway {
  constructor(
    provider,
    {
      timeoutMs = 30_000,
      maxConcurrent = 4,
      maxTokensPerDay = 0,
      now = () => Date.now(),
      maxRetries = 0,
      retryBaseMs = 250,
      sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
      circuitThreshold = 5,
      circuitCooldownMs = 60_000,
      fallbackProviders = [],
      allowFallback = false,
      allowTools = false,
    } = {},
  ) {
    this.provider = provider;
    this.timeoutMs = timeoutMs;
    this.maxConcurrent = maxConcurrent;
    this.maxTokensPerDay = maxTokensPerDay;
    this.now = now;
    this.maxRetries = maxRetries;
    this.retryBaseMs = retryBaseMs;
    this.sleep = sleep;
    this.circuitThreshold = circuitThreshold;
    this.circuitCooldownMs = circuitCooldownMs;
    this.fallbackProviders = fallbackProviders;
    this.allowFallback = allowFallback === true;
    this.allowTools = allowTools === true;
    this.circuits = new Map(); // provider name -> {failures, openUntil}
    this.inFlight = 0;
    this.ledger = {
      day: this.#day(),
      reservedTokens: 0,
      actualTokens: 0,
      calls: 0,
      rejected: 0,
      fallbacks: 0,
      retries: 0,
    };
  }

  #day() {
    return new Date(this.now()).toISOString().slice(0, 10);
  }

  #rollDay() {
    const day = this.#day();
    if (day !== this.ledger.day)
      this.ledger = {
        day,
        reservedTokens: 0,
        actualTokens: 0,
        calls: 0,
        rejected: 0,
        fallbacks: 0,
        retries: 0,
      };
  }

  #circuitOpen(name) {
    const circuit = this.circuits.get(name);
    return circuit && circuit.openUntil > this.now();
  }

  #recordFailure(name) {
    const circuit = this.circuits.get(name) ?? { failures: 0, openUntil: 0 };
    circuit.failures += 1;
    if (circuit.failures >= this.circuitThreshold)
      circuit.openUntil = this.now() + this.circuitCooldownMs;
    this.circuits.set(name, circuit);
  }

  #reserve(provider, estimate) {
    if (isLocalProvider(provider)) return false;
    if (this.maxTokensPerDay <= 0 || this.ledger.reservedTokens + estimate > this.maxTokensPerDay) {
      this.ledger.rejected += 1;
      throw coded("BUDGET");
    }
    this.ledger.reservedTokens += estimate;
    return true;
  }

  async #attempt(
    provider,
    { systemInstruction, messages, maxOutputTokens, temperature, model, signal, estimate, pending },
  ) {
    if (this.#circuitOpen(provider.name)) throw coded("CIRCUIT_OPEN");
    // O prompt efetivamente enviado inclui contexto, variáveis e memória.
    // Valida antes de reservar orçamento ou iniciar qualquer chamada externa.
    if (!isLocalProvider(provider)) {
      const pii = checkInput(
        [systemInstruction, ...messages.map((m) => m.text)].join("\n"),
      ).piiFindings;
      if (pii.length) {
        this.ledger.rejected += 1;
        throw Object.assign(coded("PII_BLOCKED"), { findings: pii });
      }
    }
    const isReal = this.#reserve(provider, estimate);
    const reserveDay = this.ledger.day;
    const releaseReserve = () => {
      // R6: falha sem usage libera a reserva (erro de cota não queima o dia).
      if (isReal && this.ledger.day === reserveDay)
        this.ledger.reservedTokens = Math.max(0, this.ledger.reservedTokens - estimate);
    };
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.timeoutMs);
    const onAbort = () => controller.abort();
    signal?.addEventListener?.("abort", onAbort, { once: true });
    let settled = false;
    const providerPromise = Promise.resolve().then(() =>
      provider.generate({
        systemInstruction,
        messages,
        maxOutputTokens,
        temperature,
        model,
        signal: controller.signal,
      }),
    );
    providerPromise.then(
      () => (settled = true),
      () => (settled = true),
    );
    // R8: a vaga de concorrência só é liberada quando esta promise assenta,
    // mesmo se timeout/abort já responderam ao chamador.
    pending?.push(providerPromise);
    try {
      const result = await Promise.race([
        providerPromise,
        new Promise((_, reject) =>
          controller.signal.addEventListener(
            "abort",
            () => reject(coded(timedOut ? "TIMEOUT" : "ABORTED")),
            { once: true },
          ),
        ),
      ]);
      this.ledger.calls += 1;
      const actual = (result.usage?.inputTokens ?? 0) + (result.usage?.outputTokens ?? 0);
      this.ledger.actualTokens += actual;
      if (isReal && actual > estimate) this.ledger.reservedTokens += actual - estimate;
      this.circuits.delete(provider.name);
      return { ...result, provider: provider.name };
    } catch (error) {
      const normalized = error?.code ? error : coded("UPSTREAM");
      if (TRANSIENT.has(normalized.code)) this.#recordFailure(provider.name);
      if (settled) releaseReserve();
      else
        // Timeout/abort com chamada viva: reserva fica até assentar; se o
        // provedor concluir com usage, cobra o real; se falhar, libera.
        providerPromise.then(
          (result) => {
            const actual = (result.usage?.inputTokens ?? 0) + (result.usage?.outputTokens ?? 0);
            if (this.ledger.day === reserveDay) {
              this.ledger.actualTokens += actual;
              if (isReal && actual > estimate) this.ledger.reservedTokens += actual - estimate;
              if (isReal && actual === 0) releaseReserve();
            }
          },
          () => releaseReserve(),
        );
      throw normalized;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener?.("abort", onAbort);
    }
  }

  // Sleep abortável (M9): cancelamento durante o backoff interrompe na hora,
  // sem esperar o delay nem disparar nova tentativa.
  async #sleepAbortable(ms, signal) {
    if (signal?.aborted) throw coded("ABORTED");
    if (!signal?.addEventListener) return this.sleep(ms);
    let onAbort;
    try {
      await Promise.race([
        this.sleep(ms),
        new Promise((_, reject) => {
          onAbort = () => reject(coded("ABORTED"));
          signal.addEventListener("abort", onAbort, { once: true });
        }),
      ]);
    } finally {
      if (onAbort) signal.removeEventListener?.("abort", onAbort);
    }
    if (signal.aborted) throw coded("ABORTED");
  }

  async #withRetries(provider, request) {
    let lastError;
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      if (request.signal?.aborted) throw coded("ABORTED");
      try {
        return await this.#attempt(provider, request);
      } catch (error) {
        lastError = error;
        const retryable = TRANSIENT.has(error.code) && error.code !== "TIMEOUT";
        if (!retryable || attempt === this.maxRetries) throw error;
        if (request.signal?.aborted) throw coded("ABORTED");
        this.ledger.retries += 1;
        const delay = Math.min(error.retryAfterMs ?? this.retryBaseMs * 2 ** attempt, 5000);
        await this.#sleepAbortable(delay, request.signal);
      }
    }
    throw lastError;
  }

  // allowedProviders (M3): undefined/null = sem restrição de agente;
  // [] = nenhum provedor permitido (fail-closed); lista = só esses, na
  // ordem primário -> fallbacks pré-autorizados. O resultado carrega o
  // provedor que realmente respondeu (result.provider).
  async generate({
    systemInstruction,
    messages,
    maxOutputTokens = 1024,
    temperature,
    model,
    signal,
    tools,
    allowedProviders,
  }) {
    this.#rollDay();
    if (tools?.length && !this.allowTools) {
      this.ledger.rejected += 1;
      throw coded("TOOLS_DENIED");
    }
    if (signal?.aborted) throw coded("ABORTED");
    const chain = [this.provider, ...(this.allowFallback ? this.fallbackProviders : [])];
    const permitted =
      allowedProviders === undefined || allowedProviders === null
        ? chain
        : chain.filter((p) => allowedProviders.includes(p.name));
    if (!permitted.length) {
      this.ledger.rejected += 1;
      throw coded("PROVIDER_DENIED");
    }
    if (this.inFlight >= this.maxConcurrent) {
      this.ledger.rejected += 1;
      throw coded("CONCURRENCY");
    }
    const estimate =
      estimateTokens(systemInstruction + messages.map((m) => m.text).join("")) + maxOutputTokens;
    const request = {
      systemInstruction,
      messages,
      maxOutputTokens,
      temperature,
      model,
      signal,
      estimate,
      pending: [],
    };
    this.inFlight += 1;
    try {
      let lastError = null;
      for (let i = 0; i < permitted.length; i++) {
        if (signal?.aborted) throw coded("ABORTED");
        try {
          const result = await this.#withRetries(permitted[i], request);
          if (i > 0) this.ledger.fallbacks += 1;
          return i > 0 ? { ...result, fallbackFrom: permitted[0].name } : result;
        } catch (error) {
          lastError = error;
          // Fallback governado: só transitório/circuito aberto, só
          // pré-autorizado e permitido pelo agente; nunca em orçamento,
          // cancelamento ou negação (M3/M9). Cada tentativa reserva orçamento.
          const canFallback = FALLBACK_ELIGIBLE.has(error.code) && i < permitted.length - 1;
          if (!canFallback) throw error;
        }
      }
      throw lastError;
    } finally {
      // R8: se alguma tentativa ainda está viva (timeout/abort ignorado pelo
      // provedor), a vaga continua ocupada até assentar — teto de
      // concorrência e custo não são furados por promise órfã.
      const pending = request.pending;
      if (pending.length)
        Promise.allSettled(pending).then(() => {
          this.inFlight -= 1;
        });
      else this.inFlight -= 1;
    }
  }
}
