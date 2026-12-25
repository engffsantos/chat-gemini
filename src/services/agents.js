import crypto from "node:crypto";
import { checkInput } from "./policy.js";

// Agentes declarativos (W9/H16): config compatível com agente.txt (texto puro
// continua válido), frontmatter opcional, templates {{variavel}} validados,
// prompts versionados imutáveis com rollback auditado, política por agente
// (bases associadas, provedores, teto de saída, ferramentas negadas por
// padrão) e saída estruturada validada por schema local (M52-M55/M57).
// Semântica explícita e segura (M3): allowedProviders/knowledgeBaseIds
// null = sem restrição além da config/ACL; [] = nenhum (fail-closed).
// Variáveis de template são DADO: nunca entram na instrução de sistema (M2).
const sha = (s) => crypto.createHash("sha256").update(s, "utf-8").digest("hex");
const fail = (code, message) => Object.assign(new Error(message), { code });
const SLUG = /^[a-z0-9][a-z0-9._-]{0,63}$/;

export function parseAgentConfig(text) {
  const raw = String(text ?? "");
  const cfg = {
    id: "default",
    name: "Assistente",
    model: null,
    temperature: null,
    maxOutputTokens: null,
    knowledgeBaseIds: null,
    allowedProviders: null,
    tools: false,
    outputSchema: null,
    promptTemplate: raw.trim(),
  };
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/); // R20: aceita CRLF
  if (!match) return cfg;
  cfg.promptTemplate = match[2].trim();
  for (const line of match[1].split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx < 0) continue;
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    if (key === "id") cfg.id = value;
    else if (key === "name") cfg.name = value;
    else if (key === "model") cfg.model = value || null;
    else if (key === "temperature") cfg.temperature = Number(value);
    else if (key === "maxOutputTokens") cfg.maxOutputTokens = Number(value);
    else if (key === "knowledgeBaseIds")
      cfg.knowledgeBaseIds = value
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);
    else if (key === "allowedProviders")
      cfg.allowedProviders = value
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);
    else if (key === "tools") {
      if (!["true", "false"].includes(value))
        throw fail("INVALID_AGENT", "tools deve ser true ou false.");
      cfg.tools = value === "true";
    } else if (key === "outputSchema") {
      try {
        cfg.outputSchema = value ? JSON.parse(value) : null;
      } catch {
        throw fail("INVALID_AGENT", "outputSchema deve ser JSON válido.");
      }
    } else throw fail("INVALID_AGENT", `Campo de agente desconhecido: ${key}`);
  }
  return cfg;
}

export function templateVariables(template) {
  return [...String(template).matchAll(/\{\{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*\}\}/g)].map((m) => m[1]);
}

// Valida variáveis como dado não confiável (M2/B7): objeto simples, tipos
// escalares, teto de tamanho e scan de segredo antes de qualquer uso.
export function validateTemplateVariables(template, variables = {}) {
  if (!variables || typeof variables !== "object" || Array.isArray(variables))
    throw fail("INVALID_TEMPLATE", "Variáveis devem ser um objeto.");
  const needed = [...new Set(templateVariables(template))];
  for (const name of needed)
    if (!Object.hasOwn(variables, name))
      throw fail("INVALID_TEMPLATE", `Variável ausente: ${name}`);
  for (const name of Object.keys(variables)) {
    if (!needed.includes(name)) throw fail("INVALID_TEMPLATE", `Variável desconhecida: ${name}`);
    const value = variables[name];
    if (!["string", "number", "boolean"].includes(typeof value))
      throw fail("INVALID_TEMPLATE", `Variável ${name} deve ser texto, número ou booleano.`);
    if (typeof value === "number" && !Number.isFinite(value))
      throw fail("INVALID_TEMPLATE", `Variável ${name} deve ser número finito.`);
    const text = String(value);
    if (text.length > 500)
      throw fail("INVALID_TEMPLATE", `Variável ${name} excede 500 caracteres.`);
    if (checkInput(text).blocked)
      throw Object.assign(
        fail("SENSITIVE_VARIABLE", `Variável ${name} contém padrão de segredo.`),
        {
          findings: checkInput(text).findings,
        },
      );
  }
  return needed;
}

// Render seguro (M2): o valor NÃO entra na instrução de sistema. O template
// vira instrução com marcador e os valores vão num bloco de dados delimitado
// (montado pelo prompt builder como mensagem de usuário, não system).
export function renderTemplateParts(template, variables = {}) {
  const needed = validateTemplateVariables(template, variables);
  const systemInstruction = String(template).replace(
    /\{\{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*\}\}/g,
    (_, name) => `[variável ${name}: valor fornecido no bloco de dados]`,
  );
  const data = Object.fromEntries(needed.map((name) => [name, String(variables[name])]));
  return { systemInstruction, variables: data };
}

// Compatibilidade: devolve só a instrução segura (sem o valor interpolado).
export function renderTemplate(template, variables = {}) {
  return renderTemplateParts(template, variables).systemInstruction;
}

const AGENT_KEYS = new Set([
  "id",
  "name",
  "model",
  "temperature",
  "maxOutputTokens",
  "knowledgeBaseIds",
  "allowedProviders",
  "tools",
  "promptTemplate",
  "outputSchema",
]);

function validateSchemaShape(schema, depth = 0) {
  if (schema === null || schema === undefined) return;
  if (typeof schema !== "object" || Array.isArray(schema) || depth > 5)
    throw fail("INVALID_AGENT", "outputSchema inválido.");
  if (JSON.stringify(schema).length > 8000)
    throw fail("INVALID_AGENT", "outputSchema excede 8000 caracteres.");
  if (
    schema.type !== undefined &&
    !["object", "array", "string", "number", "integer", "boolean"].includes(schema.type)
  )
    throw fail("INVALID_AGENT", "outputSchema com type desconhecido.");
  for (const sub of Object.values(schema.properties ?? {})) validateSchemaShape(sub, depth + 1);
  if (schema.items) validateSchemaShape(schema.items, depth + 1);
}

export function validateAgentConfig(cfg, global = {}) {
  const maxOutputCap = global.maxOutputTokens ?? 4096;
  const allowTools = global.allowTools ?? false; // M50: negação por padrão
  if (!cfg || typeof cfg !== "object" || Array.isArray(cfg))
    throw fail("INVALID_AGENT", "Configuração de agente deve ser um objeto.");
  for (const key of Object.keys(cfg))
    if (!AGENT_KEYS.has(key)) throw fail("INVALID_AGENT", `Campo de agente desconhecido: ${key}`);
  if (typeof cfg.id !== "string" || !SLUG.test(cfg.id))
    throw fail("INVALID_AGENT", "ID de agente inválido.");
  if (typeof cfg.name !== "string" || !cfg.name.trim() || cfg.name.length > 120)
    throw fail("INVALID_AGENT", "Nome do agente obrigatório (até 120 caracteres).");
  if (typeof cfg.promptTemplate !== "string" || !cfg.promptTemplate.trim())
    throw fail("INVALID_AGENT", "Prompt do agente vazio.");
  if (cfg.promptTemplate.length > 8000)
    throw fail("INVALID_AGENT", "Prompt excede 8000 caracteres.");
  if (cfg.model !== null && cfg.model !== undefined) {
    if (typeof cfg.model !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/.test(cfg.model))
      throw fail("INVALID_AGENT", "model inválido.");
  }
  if (cfg.temperature !== null && cfg.temperature !== undefined) {
    if (
      typeof cfg.temperature !== "number" ||
      !Number.isFinite(cfg.temperature) ||
      cfg.temperature < 0 ||
      cfg.temperature > 2
    )
      throw fail("INVALID_AGENT", "temperature fora da faixa 0-2.");
  }
  if (cfg.maxOutputTokens !== null && cfg.maxOutputTokens !== undefined) {
    if (!Number.isInteger(cfg.maxOutputTokens) || cfg.maxOutputTokens < 1)
      throw fail("INVALID_AGENT", "maxOutputTokens inválido.");
    if (cfg.maxOutputTokens > maxOutputCap)
      throw fail("INVALID_AGENT", `maxOutputTokens acima do teto global (${maxOutputCap}).`);
  }
  if (cfg.tools !== undefined && typeof cfg.tools !== "boolean")
    throw fail("INVALID_AGENT", "tools deve ser booleano.");
  if (cfg.tools && !allowTools)
    throw fail("INVALID_AGENT", "Ferramentas desabilitadas por política global (M50).");
  for (const field of ["knowledgeBaseIds", "allowedProviders"]) {
    const value = cfg[field];
    if (value === null || value === undefined) continue; // null = sem restrição
    if (!Array.isArray(value) || value.length > 50 || value.some((v) => typeof v !== "string"))
      throw fail("INVALID_AGENT", `${field} deve ser lista de textos (ou null).`);
  }
  for (const id of cfg.knowledgeBaseIds ?? [])
    if (!SLUG.test(id)) throw fail("INVALID_AGENT", `Base de conhecimento inválida: ${id}`);
  const knownProviders = global.knownProviders ?? [
    "fake",
    "gemini",
    "openai",
    "anthropic",
    "ollama",
  ];
  for (const p of cfg.allowedProviders ?? [])
    if (!knownProviders.includes(p)) throw fail("INVALID_AGENT", `Provedor desconhecido: ${p}`);
  validateSchemaShape(cfg.outputSchema);
  // Scan do próprio agente (B7): segredo no prompt/nome bloqueia publicação.
  const scan = checkInput(`${cfg.name}\n${cfg.promptTemplate}`);
  if (scan.blocked)
    throw Object.assign(fail("INVALID_AGENT", "Agente contém padrão de segredo."), {
      findings: scan.findings,
    });
  return cfg;
}

export class AgentRegistry {
  constructor({
    globalPolicy = {},
    now = () => Date.now(),
    maxAgents = 50,
    maxVersionsPerAgent = 20,
    maxAudit = 1000,
  } = {}) {
    this.globalPolicy = globalPolicy;
    this.now = now;
    this.maxAgents = maxAgents;
    this.maxVersionsPerAgent = maxVersionsPerAgent;
    this.maxAudit = maxAudit;
    this.agents = new Map(); // id -> {versions:[], activeVersion}
    this.audit = [];
  }

  #audit(event) {
    this.audit.push(event);
    if (this.audit.length > this.maxAudit) this.audit.splice(0, this.audit.length - this.maxAudit);
  }

  publish(cfg, actor) {
    if (!(actor?.roles ?? []).includes("admin"))
      throw fail("FORBIDDEN", "Publicar agente exige papel admin.");
    validateAgentConfig(cfg, this.globalPolicy);
    const hash = sha(JSON.stringify({ ...cfg, promptTemplate: cfg.promptTemplate }));
    let entry = this.agents.get(cfg.id);
    if (!entry) {
      if (this.agents.size >= this.maxAgents)
        throw fail("AGENT_LIMIT", "Limite de agentes atingido.");
      entry = { versions: [], activeVersion: 0 };
      this.agents.set(cfg.id, entry);
    }
    const existing = entry.versions.find((v) => v.hash === hash);
    if (existing) {
      // Republicação (mesmo hash) também é mudança de estado: auditada (B5).
      const fromVersion = entry.activeVersion;
      entry.activeVersion = existing.version;
      if (fromVersion !== existing.version)
        this.#audit({
          at: new Date(this.now()).toISOString(),
          actor: actor.id,
          action: "republish",
          agentId: cfg.id,
          version: existing.version,
          fromVersion,
          hash,
        });
      return { agent: this.#public(cfg.id), deduplicated: true };
    }
    const version = {
      version: Math.max(0, ...entry.versions.map((v) => v.version)) + 1,
      hash,
      config: structuredClone(cfg),
      publishedBy: actor.id,
      publishedAt: new Date(this.now()).toISOString(),
    };
    entry.versions.push(version);
    entry.activeVersion = version.version;
    // Cap de versões (M5/M6): poda as mais antigas não ativas.
    while (entry.versions.length > this.maxVersionsPerAgent) {
      const idx = entry.versions.findIndex((v) => v.version !== entry.activeVersion);
      if (idx < 0) break;
      entry.versions.splice(idx, 1);
    }
    this.#audit({
      at: version.publishedAt,
      actor: actor.id,
      action: "publish",
      agentId: cfg.id,
      version: version.version,
      hash,
    });
    return { agent: this.#public(cfg.id), deduplicated: false };
  }

  rollback(id, version, actor) {
    if (!(actor?.roles ?? []).includes("admin"))
      throw fail("FORBIDDEN", "Rollback de agente exige papel admin.");
    const entry = this.agents.get(id);
    if (!entry) throw fail("NOT_FOUND", "Agente não encontrado.");
    if (!entry.versions.some((v) => v.version === version))
      throw fail("NOT_FOUND", "Versão do agente não encontrada.");
    const fromVersion = entry.activeVersion;
    entry.activeVersion = version; // troca atômica do ponteiro (M54)
    this.#audit({
      at: new Date(this.now()).toISOString(),
      actor: actor.id,
      action: "rollback",
      agentId: id,
      version,
      fromVersion,
    });
    return this.#public(id);
  }

  // R11: remove agentes (exceto o default de agente.txt) cuja versão ativa
  // foi publicada pelo principal. Configuração do operador não é apagada.
  deleteByActor(actor) {
    let deleted = 0;
    for (const [id, entry] of [...this.agents]) {
      if (id === "default") continue;
      const active = entry.versions.find((v) => v.version === entry.activeVersion);
      if (active?.publishedBy !== actor?.id) continue;
      this.agents.delete(id);
      deleted += 1;
      this.#audit({
        at: new Date(this.now()).toISOString(),
        actor: actor.id,
        action: "delete_my_data",
        agentId: id,
      });
    }
    return { deletedAgents: deleted };
  }

  getActive(id = "default") {
    const entry = this.agents.get(id);
    if (!entry) return null;
    const active = entry.versions.find((v) => v.version === entry.activeVersion);
    return { ...structuredClone(active.config), version: active.version, hash: active.hash };
  }

  #public(id) {
    const entry = this.agents.get(id);
    const active = this.getActive(id);
    return {
      id,
      name: active.name,
      activeVersion: entry.activeVersion,
      hash: active.hash,
      knowledgeBaseIds: active.knowledgeBaseIds,
      allowedProviders: active.allowedProviders,
      tools: active.tools,
      model: active.model ?? null,
      temperature: active.temperature ?? null,
      structuredOutput: Boolean(active.outputSchema),
      maxOutputTokens: active.maxOutputTokens,
      versions: entry.versions.map((v) => ({
        version: v.version,
        hash: v.hash,
        publishedBy: v.publishedBy,
        publishedAt: v.publishedAt,
      })),
    };
  }

  list() {
    return [...this.agents.keys()].map((id) => this.#public(id));
  }
}

// Saída estruturada: validação local de subconjunto de JSON Schema, mesmo se
// o provedor disser suportar (M57). Saída inválida nunca é executada.
export function validateAgainstSchema(value, schema, path = "$") {
  const errors = [];
  if (!schema || typeof schema !== "object") return errors;
  if (schema.enum && !schema.enum.includes(value)) errors.push(`${path}: fora do enum permitido`);
  // R20: pattern/min/max e tamanhos do subconjunto de schema são aplicados,
  // não ignorados silenciosamente.
  if (typeof value === "string") {
    if (schema.pattern) {
      try {
        if (!new RegExp(schema.pattern).test(value)) errors.push(`${path}: fora do pattern`);
      } catch {
        errors.push(`${path}: pattern inválido no schema`);
      }
    }
    if (Number.isInteger(schema.minLength) && value.length < schema.minLength)
      errors.push(`${path}: abaixo de minLength`);
    if (Number.isInteger(schema.maxLength) && value.length > schema.maxLength)
      errors.push(`${path}: acima de maxLength`);
  }
  if (typeof value === "number") {
    if (typeof schema.minimum === "number" && value < schema.minimum)
      errors.push(`${path}: abaixo do minimum`);
    if (typeof schema.maximum === "number" && value > schema.maximum)
      errors.push(`${path}: acima do maximum`);
  }
  if (Array.isArray(value)) {
    if (Number.isInteger(schema.minItems) && value.length < schema.minItems)
      errors.push(`${path}: abaixo de minItems`);
    if (Number.isInteger(schema.maxItems) && value.length > schema.maxItems)
      errors.push(`${path}: acima de maxItems`);
  }
  const type = schema.type;
  if (type === "object") {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      errors.push(`${path}: esperado objeto`);
      return errors;
    }
    for (const req of schema.required ?? [])
      if (!(req in value)) errors.push(`${path}.${req}: obrigatório ausente`);
    for (const [key, sub] of Object.entries(schema.properties ?? {}))
      if (key in value) errors.push(...validateAgainstSchema(value[key], sub, `${path}.${key}`));
    if (schema.additionalProperties === false)
      for (const key of Object.keys(value))
        if (!(key in (schema.properties ?? {}))) errors.push(`${path}.${key}: não permitido`);
  } else if (type === "array") {
    if (!Array.isArray(value)) errors.push(`${path}: esperado array`);
    else if (schema.items)
      value.forEach((item, i) =>
        errors.push(...validateAgainstSchema(item, schema.items, `${path}[${i}]`)),
      );
  } else if (type === "string" && typeof value !== "string")
    errors.push(`${path}: esperado string`);
  else if (type === "number" && (typeof value !== "number" || !Number.isFinite(value)))
    errors.push(`${path}: esperado número`);
  else if (type === "integer" && !Number.isInteger(value)) errors.push(`${path}: esperado inteiro`);
  else if (type === "boolean" && typeof value !== "boolean")
    errors.push(`${path}: esperado boolean`);
  return errors;
}

export function parseStructuredOutput(text, schema) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    throw fail("STRUCTURED_OUTPUT_INVALID", "Saída do modelo não é JSON válido.");
  }
  const errors = validateAgainstSchema(value, schema);
  if (errors.length)
    throw fail("STRUCTURED_OUTPUT_INVALID", `Saída estruturada inválida: ${errors.join("; ")}`);
  return value;
}
