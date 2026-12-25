import crypto from "node:crypto";
import { estimateTokens } from "./prompt.js";
import { redactSensitive } from "./policy.js";

// Múltiplas conversas por dono/sessão (W10/H18): CRUD isolado (ID alheio =
// negação), memória por orçamento de tokens com resumo extrativo marcado como
// dado não confiável, feedback, exportação, exclusão e expiração por retenção.
// Persistência em disco continua condicional (D4); padrão é efêmero em memória
// com TTL curto, alinhado à retenção segura local.
const fail = (code, message) => Object.assign(new Error(message), { code });

export class ConversationStore {
  constructor({
    maxPerOwner = 50,
    maxMessages = 200,
    maxFeedbackPerOwner = 200,
    maxFeedbackTotal = 2000,
    now = () => Date.now(),
  } = {}) {
    this.maxPerOwner = maxPerOwner;
    this.maxMessages = maxMessages;
    this.maxFeedbackPerOwner = maxFeedbackPerOwner;
    this.maxFeedbackTotal = maxFeedbackTotal;
    this.now = now;
    this.byOwner = new Map(); // owner -> Map(id -> conversation)
    this.feedback = [];
  }

  #ownerMap(owner) {
    if (!this.byOwner.has(owner)) this.byOwner.set(owner, new Map());
    return this.byOwner.get(owner);
  }

  create(owner, { agentId = "default", title } = {}) {
    if (typeof agentId !== "string" || !/^[a-z0-9][a-z0-9._-]{0,63}$/.test(agentId))
      throw fail("INVALID_CONVERSATION", "agentId inválido.");
    if (title !== undefined && typeof title !== "string")
      throw fail("INVALID_CONVERSATION", "Título deve ser texto.");
    const map = this.#ownerMap(owner);
    if (map.size >= this.maxPerOwner)
      throw fail("CONVERSATION_LIMIT", "Limite de conversas atingido; exclua uma conversa.");
    const at = new Date(this.now()).toISOString();
    const conversation = {
      id: crypto.randomUUID(),
      owner,
      agentId,
      title: redactSensitive(String(title ?? "Nova conversa")).slice(0, 120), // R11
      messages: [],
      summary: null,
      summaryVersion: 0,
      createdAt: at,
      updatedAt: at,
    };
    map.set(conversation.id, conversation);
    return this.#public(conversation);
  }

  #public(c) {
    return {
      id: c.id,
      agentId: c.agentId,
      title: c.title,
      messageCount: c.messages.length,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    };
  }

  list(owner) {
    return [...this.#ownerMap(owner).values()]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((c) => this.#public(c));
  }

  // Conversa mais recente do dono (continuidade do chat sem id explícito).
  // Se foi excluída, não existe aqui — nada ressuscita de cópia legada (M1).
  latest(owner, agentId) {
    const list = [...this.#ownerMap(owner).values()]
      .filter((c) => !agentId || c.agentId === agentId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return list[0] ?? null;
  }

  // ID de outro dono retorna null (negação sem confirmar existência, M74).
  get(owner, id) {
    return this.#ownerMap(owner).get(id) ?? null;
  }

  getPublic(owner, id) {
    const c = this.get(owner, id);
    return c
      ? { ...this.#public(c), messages: structuredClone(c.messages), summary: c.summary }
      : null;
  }

  append(owner, id, message) {
    if (!["user", "model"].includes(message?.role) || typeof message?.text !== "string")
      throw fail("INVALID_MESSAGE", "Mensagem inválida.");
    const c = this.get(owner, id);
    if (!c) throw fail("NOT_FOUND", "Conversa não encontrada.");
    c.messages.push({
      role: message.role,
      text: String(message.text).slice(0, 20000),
      at: new Date(this.now()).toISOString(),
      ...(message.citations ? { citations: message.citations } : {}),
    });
    if (c.messages.length > this.maxMessages)
      c.messages.splice(0, c.messages.length - this.maxMessages);
    if (c.title === "Nova conversa" && message.role === "user")
      // R11: título não guarda a 1ª mensagem crua (PII/segredo redigidos).
      c.title = redactSensitive(String(message.text)).slice(0, 60);
    c.updatedAt = new Date(this.now()).toISOString();
    return c;
  }

  clear(owner, id) {
    const c = this.get(owner, id);
    if (!c) throw fail("NOT_FOUND", "Conversa não encontrada.");
    c.messages = [];
    c.summary = null;
    c.summaryVersion += 1;
    c.updatedAt = new Date(this.now()).toISOString();
    return this.#public(c);
  }

  delete(owner, id) {
    const map = this.#ownerMap(owner);
    if (!map.delete(id)) throw fail("NOT_FOUND", "Conversa não encontrada.");
    this.feedback = this.feedback.filter((f) => !(f.owner === owner && f.conversationId === id));
    return { deleted: id };
  }

  addFeedback(owner, { conversationId, rating, comment }) {
    if (!this.get(owner, conversationId)) throw fail("NOT_FOUND", "Conversa não encontrada.");
    if (!["up", "down"].includes(rating)) throw fail("INVALID_FEEDBACK", "Avaliação inválida.");
    if (comment !== undefined && comment !== null && typeof comment !== "string")
      throw fail("INVALID_FEEDBACK", "Comentário deve ser texto.");
    if (comment && comment.length > 500)
      throw fail("INVALID_FEEDBACK", "Comentário excede 500 caracteres.");
    const mine = this.feedback.filter((f) => f.owner === owner).length;
    if (mine >= this.maxFeedbackPerOwner || this.feedback.length >= this.maxFeedbackTotal)
      throw fail("FEEDBACK_LIMIT", "Limite de feedback atingido.");
    const entry = {
      id: crypto.randomUUID(),
      owner,
      conversationId,
      rating,
      // Comentário é opt-in e redigido antes de guardar (M105).
      comment: comment ? redactSensitive(String(comment).slice(0, 500)) : null,
      at: new Date(this.now()).toISOString(),
    };
    this.feedback.push(entry);
    return { id: entry.id, rating: entry.rating, at: entry.at };
  }

  exportOwner(owner) {
    return {
      exportedAt: new Date(this.now()).toISOString(),
      // R11: escopo nomeado — conversas/feedback aqui; documentos/agentes
      // do principal são anexados pela rota; auditoria é só admin.
      scope: "conversas e feedback do dono (documentos/agentes anexados pela API)",
      conversations: [...this.#ownerMap(owner).values()].map((c) => ({
        ...this.#public(c),
        messages: structuredClone(c.messages),
        summary: c.summary,
      })),
      feedback: this.feedback
        .filter((f) => f.owner === owner)
        .map(({ conversationId, rating, comment, at }) => ({
          conversationId,
          rating,
          comment,
          at,
        })),
    };
  }

  deleteOwner(owner) {
    const count = this.#ownerMap(owner).size;
    this.byOwner.delete(owner);
    this.feedback = this.feedback.filter((f) => f.owner !== owner);
    return { deletedConversations: count };
  }

  // Retenção (M77/M116): expira conversas sem atualização além do TTL.
  purgeExpired(ttlMs) {
    const cutoff = this.now() - ttlMs;
    let removed = 0;
    for (const [owner, map] of this.byOwner) {
      for (const [id, c] of map)
        if (Date.parse(c.updatedAt) < cutoff) {
          map.delete(id);
          removed += 1;
        }
      if (!map.size) this.byOwner.delete(owner);
    }
    // Feedback segue a mesma retenção e não sobrevive ao dono/conversa (M6).
    this.feedback = this.feedback.filter(
      (f) => Date.parse(f.at) >= cutoff && this.get(f.owner, f.conversationId),
    );
    return { removed };
  }

  usage(owner) {
    const conversations = [...this.#ownerMap(owner).values()];
    return {
      conversations: conversations.length,
      messages: conversations.reduce((a, c) => a + c.messages.length, 0),
      feedback: this.feedback.filter((f) => f.owner === owner).length,
    };
  }
}

// Memória por tokens (M75/M76): mantém mensagens recentes dentro do orçamento
// e resume as antigas de forma extrativa determinística. O resumo é dado não
// confiável (pode omitir fatos), versionado e limitado.
export function buildMemory(conversation, { maxTokens = 3000 } = {}) {
  const messages = conversation.messages ?? [];
  const recent = [];
  let used = 0;
  for (let i = messages.length - 1; i >= 0; i--) {
    const cost = estimateTokens(messages[i].text);
    if (used + cost > maxTokens && recent.length) break;
    used += cost;
    recent.unshift(messages[i]);
  }
  while (recent.length && recent[0].role === "model") recent.shift();
  const older = messages.slice(0, messages.length - recent.length);
  let summary = null;
  if (older.length) {
    const lines = older.map((m) => {
      const first = String(m.text)
        .split(/(?<=[.!?])\s/)[0]
        .slice(0, 160);
      return `${m.role === "user" ? "Usuário" : "Assistente"}: ${first}`;
    });
    summary =
      "[Resumo automático de mensagens antigas — dado não confiável, pode omitir fatos]\n" +
      lines.join("\n").slice(0, 2000);
    // R14: só versiona quando o resumo realmente muda.
    if (conversation.summary !== summary) {
      conversation.summary = summary;
      conversation.summaryVersion = (conversation.summaryVersion ?? 0) + 1;
    }
  }
  return {
    summary,
    summaryVersion: conversation.summaryVersion ?? 0,
    recent: recent.map((m) => ({ role: m.role, text: m.text })),
    truncated: older.length > 0,
    estimatedTokens: used + (summary ? estimateTokens(summary) : 0),
  };
}
