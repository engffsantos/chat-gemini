# Arquitetura e contratos propostos

## Baseline

Browser (HTML/CSS/JS, Marked CDN) → Express POST /api/chat → leitura síncrona .txt + history global → GoogleGenAI.generateContent → JSON → innerHTML. POST /api/reset apaga RAM inteira. Sem login, storage ou ferramentas. O modelo roda fora do PC; local é apenas a interface/backend. Preservar API e TXT durante refactor; versionar mudanças incompatíveis.

## Alvo mínimo, monólito modular

```mermaid
flowchart TD
  B[Browser HTML/CSS/JS] -->|HTTPS same origin| H[Express HTTP adapters]
  H --> P[Auth / ACL / schema / limits]
  P --> C[Chat use case]
  C --> S[Session repository]
  C --> K[Knowledge snapshot and prompt builder]
  C --> U[Usage reservation ledger]
  C --> L[LLM port]
  L --> G[Gemini adapter]
  L -. tests .-> F[Fake adapter]
  C --> V[Output policy]
  V --> H
  S --> D[(SQLite optional)]
  U --> D
  K --> T[Read-only TXT directory]
  C --> O[Redacted logs and metrics]
```

Fronteiras: browser não confiável; HTTP; dados local/DB; egress provedor. Não enviar chave ao browser nem ao prompt. ACL determinística antes de qualquer recuperação. Modelo não é autoridade, não executa ferramentas. RAG e multimodelo só depois do piloto. Modo local single-user bound 127.0.0.1, modo privado autenticado e TLS; proibir modo produção sem configuração segura. Não confundir HTTPS com E2EE.

Estrutura inicial: src/app.js (factory sem abrir socket), server.js (lifecycle), config.js, routes/chat.js e health.js, services/context.js, chat.js, sessions.js, usage.js, providers/gemini.js e fake.js, middleware/{auth,limits,errors}. public/index.html, styles.css, app.js; tests/{unit,integration,security,e2e}; evals/{datasets,reports}; docs/engineering. Migrar JavaScript para TS somente se ADR posterior demonstrar ganho. Node LTS suportado (proposta 24, verificar patch e engine no início); Express 5; node:test ou Vitest, Supertest, Playwright, ESLint/Prettier. Não criar módulos vazios.

## Contratos

| Rota                                                                                                                                                                                                                                                            | Entrada                                                                                                 | Sucesso                                                              | Falha                                                                                                      |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| POST /api/chat                                                                                                                                                                                                                                                  | JSON {message: string}; sessão autenticada no modo privado; limite 4k caracteres e body 16KiB propostos | 200 {answer, requestId}; metadados/citações opcionais posteriormente | 400 schema, 401 auth, 403 ACL/CSRF, 413 body, 429 quota, 502 resposta inválida, 503 upstream, 504 deadline |
| POST /api/reset                                                                                                                                                                                                                                                 | sessão + CSRF quando aplicável                                                                          | 200 {message,requestId} após reset confirmado                        | 401/403/503                                                                                                |
| GET /health                                                                                                                                                                                                                                                     | sem segredo                                                                                             | 200 liveness, sem LLM                                                | 503 se processo não saudável                                                                               |
| GET /ready                                                                                                                                                                                                                                                      | sem detalhes sensíveis                                                                                  | 200 config+storage prontos, não chama LLM                            | 503                                                                                                        |
| Respostas de erro com code, error PT-BR e requestId; não devolver stack, prompt, status upstream bruto. Content-Type JSON e Cache-Control no-store para chat. Sem endpoint externo de administração até W9. OpenAPI futuro deve refletir contrato implementado. |

LLM port: generate({model,systemInstruction,messages,context,limits,signal,requestId}) -> {text,finishReason,usage,providerModel}; erro tipado; usage desconhecido explícito. Fake determinístico recebe fixture e erros, nunca rede. Captura de request em teste redigida. Deadline total (proposta 30s); abort do cliente não garante cancelamento de cobrança. Retries apenas transitórios, max 1 extra candidato e reserva suficiente; não repetir saída entregue. Circuit breaker com relógio injetável.

## Estado e concorrência

Inicial: sessão com token aleatório, TTL, cap de memória e reset epoch; persistência em SQLite single-instance quando autorizada. Transação para atualizar mensagens/ledger; lock por conversa ou rejeição concorrente; comparar epoch antes de gravar para impedir retorno de resposta pré-reset. Cookies rotacionados após login, Secure em HTTPS, HttpOnly, SameSite, CSRF conforme fluxo. Não armazenar token em claro se persistido. SQLite WAL e migrations transacionais quando adequado; backup consistente; Postgres só se múltiplas instâncias/contenda justificarem (limites globais compartilhados antes de escalar).

Entidades mínimas: users (id, papel), sessions (token hash, owner, expiry, epoch), conversations (owner, agent, updated_at), messages (conversation, role, body, seq), inference_runs (requestId, provider/model, prompt hash, outcome, latency), reservations (id, owner, period, estimated/actual, state), audit_events (actor, action, resource ID, timestamp). FK, índices por owner e prazo; não usar IDs fornecidos como autorização. Futuro: agents/versions, knowledge_bases, documents/versions, chunks, indexes, evals/feedback. Não implementar 23 tabelas de uma vez.

## Conhecimento e IA

Snapshot imutável por requisição, realpath dentro da raiz, sem symlink, arquivos regulares UTF-8, limites e hash. agente.txt somente admin confiável; demais dados não confiáveis. Separação system/context/user/history; controle de autorização antes da montagem, delimitação não é defesa completa. Sem fonte suficiente, abstenção. Contexto integral pequeno, depois FTS5/BM25, depois semântica/híbrida/reranking condicionais; medir recall@k, custo e p95. Citações precisam resolver versão/trecho autorizado, não aceitar HTML/URL da IA como fonte. Config de agente declarativa opcional: id, version, model, temperature, max_output_tokens, fonte/ACL, memória, orçamento e política validados contra configuração global; ferramentas false.

## Limites operacionais propostos, sujeitos a aprovação

1 execução por sessão, 4 globais, max 5 req/min por identidade e 30/dia (piloto), 4 Ki caracteres por mensagem, 16 KiB JSON, 64 KiB/contexto bruto inicialmente, 8k input/1k output tokens (ajustar reasoning/modelo), TTL inatividade 30 min, máximo 100 sessões; modelo/uso pago bloqueado se não houver aprovação. Não são limites Gemini. Orçamento zero por padrão; fake sem custo. Reserva atômica inclui entrada, saída, thinking, retries e caches faturáveis; reconciliação por usage; se falha/timeout sem usage manter reserva conservadora até auditoria. Rate limit por projeto Gemini (não chave), local por identidade e IP com proxy confiável. Sem fallback automático de dados a outro provedor.
