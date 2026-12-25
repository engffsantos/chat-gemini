"use strict";
// Textos centralizados (M22)
const STRINGS = {
  user: "Você",
  bot: "Assistente",
  send: "Enviar",
  sending: "Enviando...",
  connectionError: "Erro de conexão com o servidor.",
  genericError: "Erro ao processar a resposta.",
  cleared: "Histórico limpo. Faça uma nova pergunta sobre o material TXT.",
  clearError: "Não foi possível limpar o histórico.",
  fakeMode: "Modo fake local: respostas simuladas, sem chamada a provedor de IA.",
  cancelled: "Geração cancelada.",
  emptyChat: "Nenhuma mensagem ainda. Faça uma pergunta sobre o material carregado.",
};

const form = document.getElementById("form");
const input = document.getElementById("message");
const chat = document.getElementById("chat");
const sendButton = document.getElementById("send");
const cancelButton = document.getElementById("cancel");
const resetButton = document.getElementById("reset");
const modeEl = document.getElementById("mode");
const errorEl = document.getElementById("error");
const loadingEl = document.getElementById("loading");
const conversationsEl = document.getElementById("conversations");
const conversationsEmpty = document.getElementById("conversations-empty");
const usageEl = document.getElementById("usage");
const actionStatusEl = document.getElementById("action-status");
let csrfToken = null;
let currentConversationId = null;
let currentController = null;

// Links renderizados: só http/https, sem opener, imagens externas bloqueadas (M1/M41)
if (window.DOMPurify) {
  DOMPurify.addHook("afterSanitizeAttributes", (node) => {
    if (node.tagName === "A") {
      node.setAttribute("rel", "noopener noreferrer");
      node.setAttribute("target", "_blank");
    }
  });
}

function renderBotMarkdown(text) {
  const html = window.marked ? marked.parse(String(text)) : String(text);
  return window.DOMPurify
    ? DOMPurify.sanitize(html, { FORBID_TAGS: ["img", "form", "input", "button"] })
    : "";
}

// Anuncia resultado de ações sem mensagem no chat (exportar, excluir etc.)
// para leitores de tela, via região role="status" visualmente oculta.
function announce(message) {
  if (actionStatusEl) actionStatusEl.textContent = message;
}

function showError(message) {
  errorEl.textContent = message ?? "";
  errorEl.hidden = !message;
}

function addMessage(type, text, citations, conversationId) {
  // R16: id capturado
  document.getElementById("chat-empty")?.remove();
  const div = document.createElement("div");
  div.className = `message ${type}`;
  const label = document.createElement("span");
  label.className = "label";
  label.textContent = type === "user" ? STRINGS.user : STRINGS.bot;
  const content = document.createElement("div");
  if (type === "user") {
    content.textContent = text; // usuário sempre texto puro (M1)
  } else {
    content.innerHTML = renderBotMarkdown(text); // sanitizado (M1/M41)
  }
  div.appendChild(label);
  div.appendChild(content);
  if (type === "bot" && citations?.length) {
    const list = document.createElement("ul");
    list.className = "citations";
    list.setAttribute("aria-label", "Fontes consultadas");
    for (const c of citations) {
      const item = document.createElement("li");
      item.textContent = `Fonte consultada: ${c.title} (v${c.version}, trecho ${c.start}-${c.end})`;
      list.appendChild(item);
    }
    div.appendChild(list);
  }
  if (type === "bot" && conversationId) {
    const feedback = document.createElement("div");
    feedback.className = "feedback";
    for (const [rating, labelText] of [
      ["up", "Resposta útil"],
      ["down", "Resposta não útil"],
    ]) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = rating === "up" ? "Útil" : "Não útil";
      button.setAttribute("aria-label", labelText);
      button.addEventListener("click", async () => {
        button.disabled = true;
        await api(`/api/conversations/${conversationId}/feedback`, {
          method: "POST",
          body: { rating },
        }).catch(() => showError(STRINGS.genericError));
      });
      feedback.appendChild(button);
    }
    div.appendChild(feedback);
  }
  chat.appendChild(div);
  chat.scrollTop = chat.scrollHeight;
  return content;
}

async function api(path, { method = "GET", body, signal } = {}) {
  const res = await fetch(path, {
    method,
    credentials: "same-origin",
    signal,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(method !== "GET" ? { "x-csrf-token": csrfToken ?? "" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok)
    throw Object.assign(new Error(data.error || STRINGS.genericError), {
      data,
      status: res.status,
    });
  return data;
}

async function ensureSession() {
  const res = await fetch("/api/session", { credentials: "same-origin" });
  const data = await res.json().catch(() => ({}));
  csrfToken = data.csrfToken ?? null;
  if (data.provider === "fake") modeEl.textContent = STRINGS.fakeMode;
  document.getElementById("login").hidden = !(data.authRequired && !data.authenticated);
  return data;
}

async function refreshConversations() {
  try {
    const { conversations } = await api("/api/conversations");
    conversationsEl.innerHTML = "";
    conversationsEmpty.hidden = conversations.length > 0;
    for (const c of conversations) {
      const item = document.createElement("li");
      const open = document.createElement("button");
      open.type = "button";
      open.textContent = c.title;
      if (c.id === currentConversationId) open.setAttribute("aria-current", "true");
      open.addEventListener("click", () => loadConversation(c.id));
      const del = document.createElement("button");
      del.type = "button";
      del.className = "delete";
      del.textContent = "Excluir";
      del.setAttribute("aria-label", `Excluir conversa ${c.title}`);
      del.addEventListener("click", async () => {
        await api(`/api/conversations/${c.id}`, { method: "DELETE" }).catch(() =>
          showError(STRINGS.genericError),
        );
        if (c.id === currentConversationId) {
          currentConversationId = null;
          chat.innerHTML = "";
          addMessage("bot", STRINGS.emptyChat);
        }
        refreshConversations();
        refreshUsage();
      });
      item.appendChild(open);
      item.appendChild(del);
      conversationsEl.appendChild(item);
    }
  } catch {
    conversationsEmpty.hidden = false;
  }
}

async function loadConversation(id) {
  try {
    const { conversation } = await api(`/api/conversations/${id}`);
    currentConversationId = id;
    chat.innerHTML = "";
    if (!conversation.messages.length) addMessage("bot", STRINGS.emptyChat);
    for (const m of conversation.messages)
      addMessage(m.role === "user" ? "user" : "bot", m.text, m.citations, id);
    refreshConversations();
  } catch {
    showError(STRINGS.genericError);
  }
}

async function refreshUsage() {
  try {
    const usage = await api("/api/usage");
    usageEl.textContent =
      `Provedor: ${usage.provider}. Chamadas: ${usage.chatCalls}. ` +
      `Tokens estimados/registrados hoje: ${usage.ledger.actualTokens}. ` +
      `Suas conversas: ${usage.mine.conversations} (${usage.mine.messages} mensagens).`;
  } catch {
    usageEl.textContent = "Consumo indisponível no momento.";
  }
}

document.getElementById("new-conversation").addEventListener("click", async () => {
  try {
    const { conversation } = await api("/api/conversations", { method: "POST", body: {} });
    currentConversationId = conversation.id;
    chat.innerHTML = "";
    addMessage("bot", STRINGS.emptyChat);
    refreshConversations();
    announce("Nova conversa criada.");
    input.focus();
  } catch {
    showError(STRINGS.genericError);
  }
});

document.getElementById("export").addEventListener("click", async () => {
  try {
    const data = await api("/api/export");
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "chat-gemini-export.json";
    link.click();
    URL.revokeObjectURL(url);
    announce("Exportação gerada: chat-gemini-export.json.");
  } catch {
    showError(STRINGS.genericError);
  }
});

document.getElementById("delete-data").addEventListener("click", async () => {
  try {
    await api("/api/my-data", { method: "DELETE" });
    currentConversationId = null;
    chat.innerHTML = "";
    addMessage("bot", "Seus dados desta sessão foram excluídos.");
    announce("Seus dados desta sessão foram excluídos.");
    refreshConversations();
    refreshUsage();
  } catch {
    showError(STRINGS.genericError);
  }
});

cancelButton.addEventListener("click", () => currentController?.abort());

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = input.value.trim();
  if (!message) return;
  showError(null);
  addMessage("user", message);
  input.value = "";
  sendButton.disabled = true;
  sendButton.textContent = STRINGS.sending;
  cancelButton.hidden = false;
  loadingEl.hidden = false;
  currentController = new AbortController();
  // R16: streaming não anuncia palavra a palavra no leitor de tela.
  chat.setAttribute("aria-live", "off");
  const placeholder = addMessage("bot", "");
  let streamed = "";
  try {
    if (!csrfToken) await ensureSession();
    const response = await fetch("/api/chat/stream", {
      method: "POST",
      credentials: "same-origin",
      signal: currentController.signal,
      headers: { "Content-Type": "application/json", "x-csrf-token": csrfToken ?? "" },
      body: JSON.stringify({ message, conversationId: currentConversationId ?? undefined }),
    });
    if (!response.ok || !response.body) {
      const data = await response.json().catch(() => ({}));
      if (response.status === 401 && data.code === "NO_SESSION") {
        csrfToken = null;
        currentConversationId = null;
        chat.innerHTML = "";
        conversationsEl.innerHTML = "";
        conversationsEmpty.hidden = false;
        input.value = message;
        const renewed = await ensureSession();
        await Promise.all([refreshConversations(), refreshUsage()]);
        const notice =
          renewed.authRequired && !renewed.authenticated
            ? "Sessão renovada. Entre novamente para reenviar a pergunta."
            : "Sessão renovada. Envie a pergunta novamente.";
        addMessage("bot", notice);
        announce(notice);
        return;
      }
      placeholder.textContent = data.error || STRINGS.genericError;
      showError(data.error || STRINGS.genericError);
      return;
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let finalData = null;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split("\n\n");
      buffer = events.pop() ?? "";
      for (const rawEvent of events) {
        const dataLine = rawEvent.split("\n").find((l) => l.startsWith("data: "));
        if (!dataLine) continue;
        const data = JSON.parse(dataLine.slice(6));
        if (rawEvent.startsWith("event: token")) {
          streamed += data.text;
          placeholder.textContent = streamed; // texto puro durante o stream
        } else if (rawEvent.startsWith("event: done")) finalData = data;
      }
    }
    if (finalData) {
      currentConversationId = finalData.conversationId ?? currentConversationId;
      placeholder.parentElement.remove();
      addMessage("bot", finalData.answer, finalData.citations, currentConversationId);
      if (finalData.policyWarning) showError(finalData.policyWarning); // R7
      announce("Resposta recebida."); // R16: anuncia só o final
    }
    refreshConversations();
    refreshUsage();
  } catch (error) {
    if (error?.name === "AbortError") {
      placeholder.textContent = streamed || STRINGS.cancelled;
    } else {
      placeholder.textContent = STRINGS.connectionError;
      showError(STRINGS.connectionError);
    }
  } finally {
    chat.setAttribute("aria-live", "polite");
    currentController = null;
    cancelButton.hidden = true;
    loadingEl.hidden = true;
    sendButton.disabled = false;
    sendButton.textContent = STRINGS.send;
    input.focus();
  }
});

resetButton.addEventListener("click", async () => {
  try {
    if (!csrfToken) await ensureSession();
    const response = await fetch("/api/reset", {
      method: "POST",
      credentials: "same-origin",
      headers: { "x-csrf-token": csrfToken ?? "" },
    });
    if (!response.ok) throw new Error("reset failed");
    currentConversationId = null;
    chat.innerHTML = "";
    addMessage("bot", STRINGS.cleared);
    announce(STRINGS.cleared);
    refreshConversations();
    refreshUsage();
  } catch {
    showError(STRINGS.clearError);
  }
});

document.getElementById("login").addEventListener("submit", async (event) => {
  event.preventDefault();
  const tokenInput = document.getElementById("token");
  const token = tokenInput.value;
  tokenInput.value = ""; // R16: token não fica no campo após enviar
  const res = await fetch("/api/login", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", "x-csrf-token": csrfToken ?? "" },
    body: JSON.stringify({ token }),
  });
  const data = await res.json().catch(() => ({}));
  if (res.ok) {
    csrfToken = data.csrfToken;
    document.getElementById("login").hidden = true;
    addMessage("bot", "Login realizado. Faça sua pergunta.");
    refreshConversations();
    refreshUsage();
  } else {
    showError(data.error || STRINGS.genericError);
  }
});

ensureSession()
  .then(() => {
    refreshConversations();
    refreshUsage();
  })
  .catch(() => {});
