# Log de execução da missão

## 2026-12-25 — W0 baseline

- Branch local `feat/engineering-roadmap-v2-implementation` criada da `main`
  (65f93f2) com merge local dos documentos do PR #2 (a254d640). Sem push.
- Leitura integral do código (8 arquivos) e dos 10 documentos de engenharia.
- Contagens verificadas mecanicamente: 122 requisitos (53/43/22/4), 7 épicos,
  20 histórias, 12 waves, 15 ADRs, 18 ameaças, 17 achados, 300 evals planejados.
  Divergência: manifesto `latest` vs faixas do lock; lock raiz `atividade-chat`/ISC.
- `npm ci --ignore-scripts` em cópia limpa sem credenciais: OK (106 pacotes).
- `npm audit`: bloqueado, registry respondeu 403 `policy_denied` (M35 parcial).
- Secret scan local por padrões em todo o histórico: nenhum achado.
- Caracterização: sem chave o processo sai com código 1; `GET /` 200;
  mensagem inválida retorna erro JSON; reset apaga histórico global.
- Criados `traceability.json` (122 requisitos, todos PENDING),
  `scripts/validate-traceability.mjs`, `IMPLEMENTATION_STATE.yaml` e evidência
  `evidence/baseline/W0-BASELINE.md`. Gate G0: PARTIAL.

## 2026-12-25 — W1 segurança imediata (commit bb1f856)

- `.gitignore` (.env, node_modules, logs) e `.env.example` sem segredos;
  `git check-ignore` confirmado para `.env` e `node_modules`.
- Frontend dividido em index.html/styles.css/app.js, sem CDN nem fontes externas;
  marked 18.4.4 e DOMPurify 3.5.2 locais via /vendor (smoke 200), usuário via
  textContent, Markdown da IA sanitizado, imagens externas bloqueadas.
- Copy falsa removida, lang pt-BR, label, aria-live, botão volta para "Enviar",
  textos centralizados. `agente.txt` limpo do resíduo de ferramenta e com regra
  de fundamentação; `base.txt` virou exemplo sintético rotulado.
- Gate G1: PARTIAL (sem E2E em navegador; secret scanning do GitHub não confirmado).

## 2026-12-25 — W2 fundação + W3 sessões + W4 gateway parcial (commit 6c21dec)

- Backend modular: src/config.js (validação, loopback, modelo explícito),
  src/app.js (CSP/headers, schema, limites, health/ready), services de contexto
  confinado com cache/hash/limite, prompt builder com separação instrução/dados,
  sessões isoladas com cookie HttpOnly + CSRF + rotação no login por token,
  gateway com timeout/concorrência/ledger e orçamento fail-closed, provedores
  fake determinístico (padrão sem chave) e adaptador Gemini encapsulado.
- Versões fixadas + engines Node >=22; scripts start/test/lint/format;
  ESLint + Prettier; CI GitHub Actions (arquivo apenas, nada remoto ativado);
  README reproduzível, CONTRIBUTING, SECURITY, CHANGELOG.
- Testes: 15/15 passando (node:test, fake, sem rede/credencial), lint limpo,
  `npm ci --ignore-scripts` em cópia limpa OK + testes/lint OK nessa cópia.
  Smoke local: /health 200, vendor 200, sessão emitida; servidor sobe a partir
  de outro diretório (cwd independente).
- Rastreabilidade: 13 VERIFIED_COMPLETE, 35 IMPLEMENTED_UNVERIFIED, 74 PENDING.
- Gates: G2 PARTIAL (CI não executado no GitHub, audit 403, proteção de main é
  configuração administrativa não autorizada); G3 PARTIAL (sem persistência,
  matriz de papéis/OIDC pendente D3, corrida reset sem teste); G4a PARTIAL
  (ledger em memória, sem retry/circuit breaker, usage real pendente).

## 2026-12-25 — W5 Evals determinísticos

- Dataset de 300 casos sintéticos materializado (distribuição do guia, splits
  180/60/60) + runner contra o fake: 300/300 após corrigir o fake para exigir
  termo da pergunta atual e 2 coincidências (abstenção 30/30, injeção 50/50,
  exposição 30/30). Não mede qualidade de LLM real; avaliação real pendente de
  autorização/orçamento. Gate G4: PARTIAL.

## 2026-12-25 — W6 operação parcial

- Dockerfile (node:22-alpine, usuário node, healthcheck) e .dockerignore;
  build NÃO executado (Docker indisponível neste ambiente) — M120 pendente de prova.
- GET /api/metrics autenticado (contadores + ledger, sem conteúdo de mensagens).
- RUNBOOK.md com incidentes e rollback por SHA. Gate G5: PARTIAL; G6 (publicação)
  NÃO aprovado: sem deploy, sem validação externa, decisões D1-D10 abertas.

## 2026-12-25 — Revisão independente de segurança (W1-W3) e correções

- Revisor independente confirmou 15/15 testes e apontou 5 achados altos,
  8 médios e 8 baixos; gates G1/G3 PARTIAL.
- Corrigidos: login com rate-limit por IP + CSRF + token mínimo de 32 chars e
  comparação por hash; flood anônimo não expulsa sessão autenticada e criação
  de sessão tem rate-limit; fora de loopback exige COOKIE_SECURE/HTTPS;
  allowlist de Host + checagem de Origin (anti DNS-rebinding); UI de login no
  frontend com recuperação de sessão expirada; orçamento debita
  max(reserva, consumo real); agente.txt dentro do teto de contexto; /ready
  sem expor provedor; expiração absoluta de sessão + logout; cookie malformado
  sem 500; segredos fora de app.locals; delimitadores de prompt neutralizados;
  vendor servindo só os 2 arquivos usados; código de erro por allowlist.
- Testes: 17/17 passando (2 novos cobrindo Host/token/cookie e flood).
- Residuais registrados: ledger em memória, sem retry/circuit breaker,
  TOCTOU/hardlink exige escrita local, E2E de navegador pendente.

## 2026-12-25 — W7 conhecimento rastreável (H14)

- `src/services/knowledge.js`: catálogo com metadados obrigatórios (título,
  fonte, licença, classificação, proprietário), proveniência (ator/data/fonte),
  SHA-256, deduplicação por bytes sem nova versão, versionamento imutável com
  restauração, ACL determinística antes da inferência, citações verificáveis
  (id+versão+hash+trecho literal, sem acesso não resolve), exclusão com
  tombstone e auditoria sem conteúdo.
- Formatos seguros txt/md/csv (validação UTF-8/controles/tamanho; CSV com
  neutralização de fórmula). PDF/DOCX rejeitados com 415: condicionais a
  parser isolado + validação MIME (M63), sem dependência pesada nova.
- API local: GET/POST/DELETE /api/knowledge, restore, verify-citation, audit;
  chat consome somente documentos autorizados e devolve citações.
- Testes: 22/22 (5 novos), lint limpo. Rastreabilidade: 14 VERIFIED_COMPLETE,
  52 IMPLEMENTED_UNVERIFIED, 56 PENDING. Gate G7a: PARTIAL (catálogo em
  memória, identidade multiusuário/OIDC pendente D3, sem persistência D4).

## 2026-12-25 — W8 RAG local (H17)

- `src/services/retrieval.js`: chunking reproduzível (offsets/hash/overlap),
  BM25 próprio, embeddings hash determinísticos simulados (64d, modelo
  versionado, mistura rejeitada), híbrida RRF, reranking simples, reindexação
  atômica, remoção por documento; ACL filtra antes de pontuar. Chat usa
  top-k chunks com citações de trecho (chunkId/offsets/excerpt verificável).
- Benchmark sintético (`node evals/rag-benchmark.mjs --write`, evidência em
  `docs/engineering/evidence/rag-benchmark.json`): 60 docs/180 chunks/60
  consultas rotuladas. Integral: recall 1, precision 0,0167, ~77.745 chars.
  BM25@5: recall 1, precision 0,6, ~2.302 chars. Embedding hash: recall
  0,3333. Híbrida: 0,7167. Híbrida+rerank: 0,3333.
- Decisão por evidência: **BM25 é o padrão** (`RAG_STRATEGY=bm25`);
  embedding/híbrida/reranking ficam opt-in experimentais, sem benefício
  mensurável neste corpus — não removidos, mas não padrão. Embedding real
  segue condicional a custo/privacidade (D2/D8).
- Testes: 27/27 (5 novos), lint limpo. Rastreabilidade: 15/60/47.
  Gate G7b: PARTIAL (corpus sintético; sem corpus real nem modelo semântico).

## 2026-12-25 — W9 agentes e prompts (H16)

- `src/services/agents.js`: config declarativa compatível com `agente.txt`
  (texto puro = agente default; frontmatter opcional com id/nome/modelo/
  temperatura/teto/bases/provedores/tools), templates `{{variavel}}` com
  rejeição de faltante/desconhecida, versões imutáveis com hash e dedupe,
  rollback atômico auditado, política por agente (bases associadas intersectam
  ACL, provedores permitidos, teto de saída ≤ global, ferramentas negadas
  por padrão) e saída estruturada validada por schema local.
- `agents/exemplo-suporte.txt` como template versionado; API GET/POST
  /api/agents e rollback; chat aceita `agentId`/`variables` e devolve
  id/versão/hash do agente + versão da política.
- `src/services/policy.js` (policy-v1): segredo na entrada bloqueia antes do
  provedor; saída redige padrões de segredo/PII; achados sem valores.
- Testes: 34/34 (7 novos), lint limpo. Rastreabilidade: 16/68/38.
  Gate G7c: PARTIAL (registro em memória, sem persistência/promotion flow).

## 2026-12-25 — W10 experiência e memória (H18)

- `src/services/conversations.js`: múltiplas conversas por sessão/dono (ID
  alheio = 404), histórico isolado, memória por orçamento de tokens com
  resumo extrativo determinístico marcado como dado não confiável e
  versionado, feedback com comentário redigido, exportação JSON, exclusão
  total dos dados da sessão, purge por retenção (TTL) e uso por dono.
- API: CRUD /api/conversations, feedback, /api/export, DELETE /api/my-data,
  /api/usage (painel de consumo estimado vs ledger) e POST /api/chat/stream
  (SSE com tokens incrementais, citações no evento done e cancelamento por
  desconexão/AbortController; gateway distingue ABORTED de TIMEOUT).
- Frontend: sidebar de conversas, nova/excluir, exportar/excluir dados,
  painel de consumo, citações por resposta, feedback útil/não útil, botão
  Cancelar, estados loading/erro (role=alert)/vazio, skip-link, foco visível,
  responsivo e prefers-reduced-motion. Alvo WCAG 2.2 AA **sem declarar
  conformidade**: axe, leitor de tela e E2E de navegador pendentes.
- Testes: 39/39 (5 novos), lint limpo. Rastreabilidade: 16/77/29.
  Gate G7d: PARTIAL (sem E2E browser; persistência condicional D4).

## 2026-12-25 — W11 provedores e ferramentas (H19)

- Adaptadores OpenAI/Anthropic/Ollama (`src/providers/http-providers.js`)
  atrás do gateway, **desabilitados por padrão** (fail-closed sem rede):
  OpenAI/Anthropic exigem `ENABLE_REAL_PROVIDERS=true` + chave + modelo
  explícito + orçamento; Ollama exige `ENABLE_OLLAMA=true`, modelo e endpoint
  loopback (remoto só opt-in). Contratos testados com HTTP mock local
  (requisição, usage, finish reason, 429/503 sem vazar chave); zero chamada
  real, zero credencial real.
- Gateway: retry limitado opt-in só transitório (Retry-After com teto, 4xx
  não retenta), circuit breaker com half-open e relógio injetável, fallback
  somente pré-autorizado (`FALLBACK_PROVIDERS`) e transitório, ferramentas
  negadas por padrão (`TOOLS_DENIED`).
- Catálogo de modelos (`src/providers/catalog.js`) + `docs/engineering/PROVIDERS.md`:
  custo/privacidade por provedor, preço desconhecido = `null` (nunca
  inventado), preview/descontinuado bloqueado, cache de provedor não
  habilitado.
- Testes: 45/45 (6 novos), lint limpo. Rastreabilidade: 16/85/21.
  Gate G7: PARTIAL (sem ADR aprovado, sem chamada real, D2/D4 abertos).

## 2026-12-25 — Fechamento W7–W11 (local, sem push)

- Cobertura (`node --experimental-test-coverage --test tests/*.test.js`):
  linhas 90,84%, branches 76,98%, funções 89,79% (adaptador Gemini e fábrica
  de provedores reais pouco cobertos por desenho: nenhuma chamada real).
- Evals fake: 300/300. Lint limpo. `format:check` segue falhando em docs
  pré-existentes (20 arquivos); código-fonte formatado, sem reformatação em
  massa. Rascunho `FINAL_ENGINEERING_REPORT.md` com classificação
  DOCUMENTATION/IMPLEMENTATION/LOCALLY_VERIFIED/EXTERNAL_PENDING/
  PRODUCTION_READY (não) e defaults D1–D10. Revisão independente final é do
  pai; push agrupado aguarda aprovação.

## 2026-12-25 — Correções da revisão independente W7–W11 (A1, M1–M10, B1–B9)

- A1: principal/papéis explícitos — loopback sem token = admin local;
  `APP_ACCESS_TOKEN` = papel local sem admin; `APP_ADMIN_TOKEN` separado =
  admin; fora de loopback ambos obrigatórios; `IDENTITY_MODE` compartilhado/
  multiusuário recusado sem OIDC real (nenhum OIDC falso).
- M1/M6: removida a cópia legada `session.history`; exclusão não ressuscita;
  logout/expiração apagam conversas (ownerId estável na rotação); fake só
  guarda metadados com teto; seed removido reconcilia; caps de versões.
- M2/B7: variáveis de template são dado delimitado fora do system, com
  `Object.hasOwn`, tipos escalares e scan; policy-v2 com padrões adicionais
  (JWT/AWS/GitHub fine-grained/atribuição/URL com credencial/CNPJ/telefone/
  cartão); scan também em documentos e agentes, achados sem valores.
- M3/M4/B5/B6: política `allowedProviders` no gateway (`null`=sem restrição,
  `[]`=nenhum), fallback filtrado e `result.provider` real;
  `maxOutputTokens=min(agente,config)` em todos os provedores + reserva;
  temperature/model (divergência falha) e structured output ligados ao chat;
  modelo real exige allowlist `ALLOWED_MODELS`; Anthropic funde papéis
  consecutivos.
- M5: caps de documentos/bytes/versões/agentes/feedback/audit/chunks, rate
  limits por IP nos endpoints e índice incremental (`syncDocuments`).
- M7: citações rotuladas "consultadas", excerpt = slice original por offsets
  e redigido, verificação por offsets/hash; abstenção não suprime fontes.
- M8: `redirect: "error"`, baseUrl validada (HTTPS/host oficial ou opt-in,
  sem rede privada/metadados/credencial), cap de 1 MB na resposta.
- M9: streaming rotulado `simulated` (sem stream nativo), persistência só
  após conclusão, sleep de retry abortável, `CIRCUIT_OPEN` elegível a
  fallback. M10: syncSeed sem auditoria em no-op, id com hash do nome.
- B1–B4: dedupe sem vazar metadados sem ACL; CSV header/`|` neutralizados;
  aberturas de delimitador forjadas neutralizadas; BM25 com estatísticas só
  do pool autorizado. B9: benchmark com limitações explícitas e consultas
  sem marcador (números principais inalterados).
- B8: M8/M20/M21 rebaixados de VERIFIED_COMPLETE para
  IMPLEMENTED_UNVERIFIED (evidência insuficiente: sem homologação real,
  sem E2E browser, format:check/CI pendentes). M52/M61/M65 mantidos com
  evidência reforçada e residual registrado.
- Testes: 58/58 (13 novos em `tests/review-w7-w11.test.js`), lint limpo,
  evals fake 300/300, benchmark regravado, cobertura linhas 92,69% /
  branches 79,04%. Rastreabilidade: 13/88/21. Sem push/deploy/chamada real.

## 2026-12-25 — CI remoto e correção de dependências (SCA/M35)

- Fernando commitou `.github/workflows/ci.yml` na branch (5caaab2); CI real
  no GitHub: instalação, lint, testes 58/58, cobertura 92,72%/79,23%,
  rastreabilidade 122 e evals fake 300/300 PASS; `npm audit` FAIL com 5
  vulnerabilidades (crítica proxy-addr; altas body-parser, protobufjs, ws;
  moderada qs). Audit local segue 403 policy_denied neste ambiente, então a
  correção usou os dados do CI e `npm view`.
- Correção: `express` 5.2.1 -> 5.3.0 (traz proxy-addr 2.0.8, body-parser
  2.4.0 e qs 6.17.2); overrides npm `protobufjs ^7.6.6` e `ws ^8.23.4`
  (mesmo major, sem saltar `@google/genai` 1.52.0 para a v3 sem teste contra
  API real, proibido nesta missão). Resultado no lock: proxy-addr 2.0.7 ->
  2.0.8, body-parser 2.2.2 -> 2.4.0, qs 6.15.1 -> 6.17.2, protobufjs
  7.5.6 -> 7.6.6, ws 8.20.0 -> 8.23.4.
- Verificação local: `npm ci --ignore-scripts` em cópia limpa OK, testes
  58/58, lint limpo, rastreabilidade OK, evals fake 300/300. CI remoto ainda
  não reexecutou após a correção: nenhum PASS remoto declarado; M35 segue
  pendente de confirmação do audit no GitHub.

## 2026-12-25 — Frentes E2E/segurança/decisões e correções R1–R20 (resumo)

- E2E DOM jsdom 13/13 + axe 0 violações; specs Playwright prontas, download
  do Chromium bloqueado neste ambiente (timeout `cdn.playwright.dev`) —
  detalhe em `docs/e2e-acessibilidade.md`. Correções a11y: `role=log`,
  `<main>` antes da lateral, contraste 4,23:1 → 5,7:1.
- Frente B (`SECURITY-VALIDATION-B.md`): Docker multi-stage não-root
  validado estaticamente + runtime simulado (**build real não executado**,
  sem Docker); DAST local 40/40 (headers Permissions/COOP/CORP adicionados);
  SAST 0 fora da allowlist; secret scan limpo; SBOM CycloneDX regenerado;
  carga 20 sessões/100 chats p95 ~270 ms com isolamento.
- `DECISIONS-D1-D10.md`: alternativas/recomendações, risco do preview
  automático da Vercel (configuração intocada) e revisão independente
  R1–R20 (Apêndice A) corrigida/mitigada com regressões (Apêndice B):
  provedor real só com opt-in explícito, curadoria só admin, ACL validada,
  reserva de orçamento liberada em falha, PII/SSRF, export/delete com
  escopo, citações persistentes, cookie deslizante, tetos de config.
  `npm test` subiu de 58/58 para **88/88**.
- CI GitHub verde reportado em `b8efda4` (58/58, audit limpo, evals fake
  300/300) refere-se ao estado anterior a estas frentes; CI novo pendente.

## 2026-12-25 — Reavaliação final item a item e documentos (sem push)

- Matriz `traceability.json` reavaliada requisito a requisito contra aceite
  e evidência citada: **13/88/21 → 31 VERIFIED_COMPLETE /
  75 IMPLEMENTED_UNVERIFIED / 16 PENDING**. Promoções a completo (18) só
  onde o aceite é demonstrável localmente; PENDING→IMPLEMENTED_UNVERIFIED
  (6: M35/M36/M49/M117/M118/M119) onde há equivalente local medido mas o
  aceite pede validação externa; **M96 rebaixado** para PENDING (cache do
  provedor não implementado). Achado: IDs `EV-CON-001..020` duplicados no
  dataset (M98 não promovido). Nada promovido que dependa de CI novo,
  navegador real, Docker real, modelo real ou D1–D10.
- Reexecução nesta rodada: `npm test` 88/88, lint limpo,
  `validate:traceability` OK, `test:e2e:dom` 13/13, `test:a11y` 4/4
  (axe 0 violações em jsdom), evals fake 300/300, DAST 40/40, SAST 0 fora
  da allowlist (26 arquivos/5.171 linhas), secret scan limpo (92 arquivos +
  histórico 112 commits), SBOM atual com 216 componentes, carga 100/100
  p95 ~260 ms, runtime/SIGTERM 3/3. `format:check` falha em 19 arquivos
  pré-existentes (docs/dataset).
- Gates reavaliados em `FINAL_ENGINEERING_REPORT.md`: todos PARTIAL,
  **G6 BLOCKED**; classificação DOCUMENTATION/IMPLEMENTATION parciais,
  LOCALLY_VERIFIED sim, EXTERNAL_VALIDATION_PENDING sim,
  **PRODUCTION_READY não**.
- Bloqueios registrados: branch local divergiu da remota (merge-base
  65f93f2) e o `ci.yml` local regride vs workflow remoto `5caaab2`
  (actions `@v4`/Node 22/`format:check`/audit não-bloqueante) — reconciliar
  antes de push; trecho aditivo de jobs `e2e`/`security` consolidado no
  relatório final para Fernando (`.github/workflows` não editado).
  Preview Vercel automático segue risco aberto, configuração intocada.

## 2026-12-25 — Correção IDs duplicados dos evals (M98)

- Causa: `evals/generate-dataset.mjs` derivava o prefixo das 3 primeiras
  letras da categoria; `concepts` e `contradiction` colidiam em `EV-CON-*`
  (280 IDs únicos/300). Correção: mapa de prefixos explícito
  (`contradiction` → `EV-CTR-*`, demais inalterados) e guarda de unicidade
  no gerador que falha se houver duplicata.
- Dataset regenerado: 300 casos, 300 IDs únicos, splits 180/60/60 e
  conteúdo inalterados (diff só nos 20 IDs de contradiction).
  `node evals/run-evals.mjs` → 300/300 no fake.
- M98 promovido a VERIFIED_COMPLETE na matriz; contagens
  31/75/16 → **32/74/16**. Gates inalterados (G4 segue PARTIAL:
  avaliação com modelo real não autorizada).

## 2026-12-25 — Dívida de formatação zerada

- `format:check` falhava em 19 arquivos. Prettier aplicado só nos 18
  arquivos de documentação/configuração que falhavam (diff verificado:
  apenas formatação — tabelas, quebras e espaços). `evals/dataset.json`
  entrou no `.prettierignore` com justificativa: é gerado por
  `evals/generate-dataset.mjs` e formatar criaria diff ruidoso a cada
  regeneração (mesmo tratamento de `traceability.json`/SBOM).
- Resultado: `format:check` limpo, 88/88 testes, lint limpo,
  `validate:traceability` OK (32/74/16), evals fake 300/300.
