// Política de dados versionada (W9/H13 parcial): detecção determinística de
// segredos/PII sintéticos na entrada, saída, variáveis, agentes e documentos.
// Achados registram só o tipo e a contagem, nunca o valor (B7). Não substitui
// revisão de privacidade (D4/M114).
export const POLICY_VERSION = "policy-v2";

const PATTERNS = [
  [
    "api_key",
    /\b(?:sk-(?:ant-|proj-)?[A-Za-z0-9_-]{16,}|AIza[A-Za-z0-9_-]{20,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|glpat-[A-Za-z0-9_-]{16,}|xox[baprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35})\b/g,
  ],
  ["bearer_token", /\bBearer\s+[A-Za-z0-9._-]{16,}/gi],
  ["private_key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/g],
  // JWT (três segmentos base64url, header típico eyJ).
  ["jwt", /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g],
  // Atribuição genérica de segredo: api_key=..., password: ..., token="..."
  [
    "secret_assignment",
    /\b(?:api[_-]?key|access[_-]?token|auth[_-]?token|password|passwd|secret|client[_-]?secret)\s*[:=]\s*["']?[^\s"',;]{8,}/gi,
  ],
  // URL com credencial embutida (scheme://user:pass@host).
  ["url_credential", /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:[^\s/@]+@/gi],
  // R7: segredo em query string (?key=..., &api_key=...) e Basic auth.
  ["secret_query", /[?&](?:key|api[_-]?key|access[_-]?token|token|secret)=[^\s&#]{8,}/gi],
  ["basic_auth", /\bBasic\s+[A-Za-z0-9+/=]{16,}/g],
  ["cpf", /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g],
  ["cnpj", /\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g],
  ["email", /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g],
  // Telefone BR com DDD (fixo/celular), com ou sem +55.
  ["phone_br", /(?:\+55\s?)?\(?\b\d{2}\)?\s?9?\d{4}[- ]\d{4}\b/g],
  // Cartão: 13-19 dígitos agrupados (sinal forte; pode gerar falso positivo).
  ["credit_card", /\b(?:\d[ -]?){12,18}\d\b/g],
];
const SECRET_TYPES = new Set([
  "api_key",
  "bearer_token",
  "private_key",
  "jwt",
  "secret_assignment",
  "url_credential",
  "secret_query",
  "basic_auth",
]);

export function scanSensitive(text) {
  const findings = [];
  for (const [type, pattern] of PATTERNS) {
    pattern.lastIndex = 0;
    const matches = String(text ?? "").match(pattern);
    if (matches) findings.push({ type, count: matches.length, secret: SECRET_TYPES.has(type) });
  }
  return findings;
}

export function redactSensitive(text) {
  let out = String(text ?? "");
  for (const [type, pattern] of PATTERNS) {
    pattern.lastIndex = 0;
    out = out.replace(pattern, `[removido:${type}]`);
  }
  return out;
}

// Entrada com segredo é bloqueada antes do provedor. PII é sinalizada
// (piiFindings, só tipo/contagem) e o app bloqueia o envio a provedor
// externo (R7); no fake local apenas avisa. Scan é defesa em profundidade,
// não DLP: segredo partido/ofuscado pode passar.
export function checkInput(text) {
  const findings = scanSensitive(text);
  return {
    policyVersion: POLICY_VERSION,
    findings,
    piiFindings: findings.filter((f) => !f.secret),
    blocked: findings.some((f) => f.secret),
  };
}

// Aplique a política aos valores JSON já decodificados (incluindo escapes).
// Chaves ou números sensíveis são recusados, não convertidos silenciosamente.
export function redactStructured(value) {
  if (typeof value === "string") return redactSensitive(value);
  if (typeof value === "number" && scanSensitive(String(value)).length)
    throw new Error("Saída estruturada com número sensível.");
  if (Array.isArray(value)) return value.map(redactStructured);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => {
        if (scanSensitive(key).length) throw new Error("Saída estruturada com chave sensível.");
        return [key, redactStructured(item)];
      }),
    );
  }
  return value;
}
