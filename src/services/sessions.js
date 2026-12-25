import crypto from "node:crypto";

// Sessões server-side isoladas (M3): id aleatório criptográfico em cookie
// HttpOnly, TTL, teto de sessões, epoch para reset seguro durante geração
// (M79) e token CSRF por sessão (M27). Sem persistência nesta etapa.
//
// Identidade (A1): papéis NUNCA são derivados por padrão no uso — a sessão
// nasce sem papéis e só recebe principal/papéis explícitos de quem a cria
// (configuração local single-user ou login com token de acesso/admin).
// ownerId é estável entre rotações de id (login) e é a chave das conversas;
// expiração/destruição notificam onExpire para apagar os dados do dono (M6).
export class SessionStore {
  constructor({
    ttlMs = 30 * 60 * 1000,
    maxSessions = 100,
    now = () => Date.now(),
    onExpire,
  } = {}) {
    this.ttlMs = ttlMs;
    this.maxSessions = maxSessions;
    this.now = now;
    this.onExpire = onExpire ?? (() => {});
    this.sessions = new Map();
  }

  #expire(id, session) {
    this.sessions.delete(id);
    try {
      this.onExpire(session);
    } catch {
      /* limpeza de dados não pode derrubar a sessão de outro usuário */
    }
  }

  #prune() {
    const t = this.now();
    for (const [id, s] of this.sessions) if (t - s.lastSeen > this.ttlMs) this.#expire(id, s);
    while (this.sessions.size >= this.maxSessions) {
      // Expulsa anônimas antes de autenticadas (flood não derruba login legítimo).
      const oldest = [...this.sessions.entries()].sort(
        (a, b) =>
          Number(a[1].authenticated) - Number(b[1].authenticated) || a[1].lastSeen - b[1].lastSeen,
      )[0];
      if (!oldest) break;
      this.#expire(oldest[0], oldest[1]);
    }
  }

  create() {
    this.#prune();
    const id = crypto.randomBytes(32).toString("base64url");
    const session = {
      id,
      ownerId: crypto.randomUUID(),
      csrfToken: crypto.randomBytes(32).toString("base64url"),
      epoch: 0,
      authenticated: false,
      principalId: null,
      roles: [],
      createdAt: this.now(),
      lastSeen: this.now(),
      requestTimestamps: [],
    };
    this.sessions.set(id, session);
    return session;
  }

  get(id) {
    if (!id) return null;
    const session = this.sessions.get(id);
    if (!session) return null;
    const absoluteTtl = Math.max(this.ttlMs, 12 * 60 * 60 * 1000);
    if (
      this.now() - session.lastSeen > this.ttlMs ||
      this.now() - session.createdAt > absoluteTtl
    ) {
      this.#expire(id, session);
      return null;
    }
    session.lastSeen = this.now();
    return session;
  }

  destroy(id) {
    const session = this.sessions.get(id);
    if (session) this.#expire(id, session);
  }

  reset(session) {
    session.epoch += 1;
  }

  rotate(session) {
    // Rotação de id após login (M29): invalida o cookie antigo. ownerId e
    // papéis são preservados (conversas pré-login não ficam órfãs, M6).
    this.sessions.delete(session.id);
    session.id = crypto.randomBytes(32).toString("base64url");
    session.csrfToken = crypto.randomBytes(32).toString("base64url");
    this.sessions.set(session.id, session);
    return session;
  }
}

export function parseCookies(header = "") {
  const out = {};
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k) {
      try {
        out[k] = decodeURIComponent(v.join("=") || "");
      } catch {
        out[k] = "";
      }
    }
  }
  return out;
}

export function sessionCookie(session, { secure = false, ttlMs = 30 * 60 * 1000 } = {}) {
  const attrs = [
    `cg_session=${encodeURIComponent(session.id)}`,
    "HttpOnly",
    "SameSite=Lax",
    "Path=/",
    `Max-Age=${Math.floor(ttlMs / 1000)}`,
  ];
  if (secure) attrs.push("Secure");
  return attrs.join("; ");
}
