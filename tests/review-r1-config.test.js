import test from "node:test";
import assert from "node:assert/strict";
import { loadConfig } from "../src/config.js";
import { validateModelSelection } from "../src/providers/catalog.js";

test("R1 chave presente sem LLM_PROVIDER continua fake (env herdada não ativa real)", () => {
  const c = loadConfig({
    GEMINI_API_KEY: "chave-sintetica",
    GEMINI_MODEL: "modelo-ga",
    ALLOWED_MODELS: "modelo-ga",
    MAX_TOKENS_PER_DAY: "100000",
  });
  assert.equal(c.provider, "fake");
});

test("R1 gemini explícito sem ENABLE_REAL_PROVIDERS é recusado; com opt-in passa na config", () => {
  assert.throws(
    () => loadConfig({ LLM_PROVIDER: "gemini", GEMINI_API_KEY: "x", GEMINI_MODEL: "modelo-ga" }),
    /ENABLE_REAL_PROVIDERS/,
  );
  const c = loadConfig({
    LLM_PROVIDER: "gemini",
    ENABLE_REAL_PROVIDERS: "true",
    GEMINI_API_KEY: "x",
    GEMINI_MODEL: "modelo-ga",
  });
  assert.equal(c.provider, "gemini");
});

test("R1 fallback gemini exige opt-in e chave/modelo na config", () => {
  assert.throws(() => loadConfig({ FALLBACK_PROVIDERS: "gemini" }), /ENABLE_REAL_PROVIDERS/);
  assert.throws(
    () => loadConfig({ FALLBACK_PROVIDERS: "gemini", ENABLE_REAL_PROVIDERS: "true" }),
    /GEMINI_API_KEY e GEMINI_MODEL/,
  );
  assert.throws(
    () => loadConfig({ FALLBACK_PROVIDERS: "ollama", ENABLE_OLLAMA: "true" }),
    /OLLAMA_MODEL/,
  );
});

test("R1 ALLOW_PREVIEW_MODEL não ressuscita preview (código morto removido)", () => {
  assert.throws(
    () =>
      loadConfig({
        LLM_PROVIDER: "gemini",
        ENABLE_REAL_PROVIDERS: "true",
        GEMINI_API_KEY: "x",
        GEMINI_MODEL: "m-preview",
        ALLOW_PREVIEW_MODEL: "true",
      }),
    /preview/,
  );
  assert.throws(
    () => validateModelSelection("gemini", "m-preview", { allowedModels: ["m-preview"] }),
    (e) => e.code === "MODEL_BLOCKED",
  );
});

test("R18 tetos de configuração rejeitam valores absurdos", () => {
  for (const env of [
    { PORT: "99999" },
    { MAX_SESSIONS: "999999" },
    { MAX_OUTPUT_TOKENS: "999999" },
    { LLM_TIMEOUT_MS: "999999999" },
    { MAX_TOKENS_PER_DAY: "999999999999" },
    { SESSION_TTL_MS: "999999999" },
  ])
    assert.throws(() => loadConfig(env), /entre/, JSON.stringify(env));
  assert.equal(loadConfig({ PORT: "0" }).port, 0);
  assert.equal(loadConfig({}).provider, "fake");
});
