# Relatório final de engenharia — chat-gemini

Data: 2026-12-25 (reavaliação final) · Branch local
`feat/engineering-roadmap-v2-implementation` · Baseline `main` 65f93f2 ·
**Sem push nesta rodada, sem merge em main, sem deploy, sem chamada real de
IA e sem credencial real.** Decisões D1–D10 aprovadas por Fernando em
2026-12-25, todas na alternativa recomendada (`DECISIONS-D1-D10.md`, com
Apêndices A/B da revisão independente R1–R20); ações administrativas de
D6/D9 (preview Vercel, proteção de `main`, scanners) seguem pendentes dele.

## Classificação honesta do estado

| Dimensão                    | Estado               | Evidência / limite                                                                                                                                                                                                                                                                                              |
| --------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DOCUMENTATION               | Parcial              | Auditoria/roadmap/arquitetura/ADRs/threat model/evals/runbook/providers/decisões/este relatório existem; D1–D10 aprovados pelo proprietário em 2026-12-25; ADRs ainda não aprovados.                                                                                                                            |
| IMPLEMENTATION              | Parcial              | W0–W11 implementadas localmente no escopo seguro; 16 requisitos seguem PENDING (lista abaixo).                                                                                                                                                                                                                  |
| LOCALLY_VERIFIED            | Sim, no escopo local | `npm test` **88/88**, lint limpo, `validate:traceability` OK, E2E DOM jsdom **13/13**, axe/jsdom **0 violações** (4 testes), evals fake **300/300**, DAST local **40/40**, SAST **0 fora da allowlist**, secret scan limpo, carga 20 sessões/100 chats p95 ~260–276 ms com isolamento, benchmark RAG sintético. |
| EXTERNAL_VALIDATION_PENDING | Sim                  | CI novo sobre o estado atual, E2E em navegador real (Playwright), build/scan/digest Docker, ZAP/CodeQL/secret scanning do GitHub, proteção de `main`, provedor/modelo real, revisão humana e leitor de tela **não executados**.                                                                                 |
| PRODUCTION_READY            | **Não**              | Gate G6 BLOCKED; D1–D10 aprovadas como uso local sem deploy; sem TLS/hospedagem/SLO/persistência/OIDC validados; preview Vercel automático é risco aberto (abaixo).                                                                                                                                             |

## Rastreabilidade reavaliada item a item (122 requisitos)

Fonte: `traceability.json` (validada por `scripts/validate-traceability.mjs`),
reavaliada requisito a requisito contra o texto de aceite e evidência
verificável citada por item (arquivos/testes/evidência/residual).

**Antes: 13 VERIFIED_COMPLETE / 88 IMPLEMENTED_UNVERIFIED / 21 PENDING.
Depois: 31 / 75 / 16.**

Regra aplicada: nada foi promovido a VERIFIED_COMPLETE se o aceite depende de
CI novo, navegador real, Docker real, modelo real ou decisão D1–D10.
IMPLEMENTED_UNVERIFIED = código + evidência local sem a validação
externa/humana que o aceite pede — não é "pronto".

### Promoções IMPLEMENTED_UNVERIFIED → VERIFIED_COMPLETE (18)

Aceite demonstrável localmente, com teste/evidência nomeados na matriz:
M2 segredos fora do Git (check-ignore + secret scan árvore/histórico limpo),
M25 cabeçalhos (DAST 40/40; HSTS só com COOKIE_SECURE), M26 CORS (sem ACAO,
Origin externa 403), M27 CSRF (ausente/forjado 403, Origin em todo mutante,
login com CSRF), M33 limite global (concorrência do gateway + carga/rajada
429), M42 separação semântica (variáveis/resumo como dado fora do system),
M50 ferramentas negadas, M53/M54 versionamento e rollback de prompts
auditados, M57 saídas estruturadas (schema local incl. pattern/min/max),
M59 catálogo (CRUD auditado, curadoria só admin), M60 metadados obrigatórios
validados, M67 BM25 (benchmark vs integral + ACL), M71 citações verificáveis
(offsets/hash, inexistente rejeitada, persistem, UI), M72 exclusão/reindexação,
M74 múltiplas conversas isoladas (inclusive sob carga), M80 contrato LLM
(mocks sem rede), M103 métricas de retrieval (recall/precision/latência no
benchmark sintético). Residuais (persistência D4, identidade D3, corpus real
D8) continuam registrados por item — não fazem parte do aceite promovido.

### Promoções PENDING → IMPLEMENTED_UNVERIFIED (6)

Equivalente local existe e foi medido, mas o aceite pede validação externa:
M35 SCA (audit limpo no CI `b8efda4` do estado 58/58; deps novas ainda não
auditadas em CI novo, audit local 403), M36 DAST (local 40/40; não é ZAP em
staging), M49 red teaming (duas revisões independentes corrigidas com
reteste; sem periodicidade/dono/prazo formais), M117 SBOM (CycloneDX 1.5,
**216 componentes** do lock atual; sem SBOM de imagem/por commit em CI),
M118 SAST (próprio+ESLint, 0 fora da allowlist; não substitui CodeQL),
M119 secret scanning (scanner local limpo; GitHub não confirmado).

### Demissão (1) e achado novo

- **M96 cache do provedor: IMPLEMENTED_UNVERIFIED → PENDING.** Não há
  implementação de cache — só a decisão documentada de não habilitar. Sem
  medição de hit/retenção/custo nem teste de desligamento, não é
  "implementado".
- **M98 dataset de evals: corrigido e promovido a VERIFIED_COMPLETE**
  (2026-12-25, rodada seguinte): a colisão era de prefixo — `concepts` e
  `contradiction` geravam ambos `EV-CON-*`. Contradiction passou a
  `EV-CTR-001`..`EV-CTR-020`, com mapa de prefixos explícito e guarda de
  unicidade no gerador. Resultado: 300 casos, **300 IDs únicos**, splits
  180/60/60 inalterados, runner 300/300 no fake. Contagens atualizadas:
  **32 VERIFIED_COMPLETE / 74 IMPLEMENTED_UNVERIFIED / 16 PENDING**.
  Execução contra modelo real segue pendente de autorização.

### PENDING restantes (16)

M34 TLS, M56 regressão de prompts, M58 A/B, M94 cota por usuário,
M96 cache do provedor, M99 groundedness, M100 relevância, M101 alucinação,
M104 regressão de modelos, M106 revisão humana, M108 tracing OTel,
M109 alertas, M112 backup/restore, M114 privacidade, M115 termos do
provedor, M121 ambientes separados. Cada um tem o bloqueio registrado na
matriz (quase todos dependem de D1–D10, modelo real ou hospedagem).

## Evidências desta rodada (verificadas nos arquivos/commits e reexecutadas)

- **CI GitHub verde em `b8efda4`** (reportado pela missão; commit não está no
  histórico local): 58/58 testes, audit limpo, evals fake 300/300 — estado
  anterior às frentes E2E/segurança/R1–R20. **Não prova o estado atual**;
  CI novo é pendência externa.
- **E2E DOM jsdom 13/13 + axe 0 violações** (`test:e2e:dom`, `test:a11y`,
  reexecutados). Specs Playwright prontas (`e2e/chat.spec.js`); download do
  Chromium bloqueado neste ambiente (timeout `cdn.playwright.dev`, registrado
  em `docs/e2e-acessibilidade.md`). jsdom não prova layout/contraste
  computado/foco visual nem conformidade WCAG.
- **Segurança local reexecutada:** DAST 40/40, SAST 26 arquivos/5.171 linhas
  0 fora da allowlist (9 justificadas), secret scan 92 arquivos + histórico
  (112 commits) sem segredo real, SBOM 216 componentes, carga 20 sessões/100
  chats 100/100 p95 ~260 ms nesta reexecução (~266–276 ms na Frente B),
  isolamento ok, runtime/SIGTERM 3/3. Números da Frente B
  (`SECURITY-VALIDATION-B.md`: SBOM 184, 71 arquivos) são anteriores às
  dependências de E2E; valem os atuais acima.
- **Docker:** multi-stage não-root + healthcheck validados estaticamente e
  runtime simulado (usuário `nobody`, somente-leitura). **Build/run/scan
  reais NÃO executados** (sem Docker neste ambiente); base sem digest (M120).
- **Revisão independente R1–R20:** corrigida/mitigada com testes de regressão
  (`DECISIONS-D1-D10.md` Apêndice B). Residuais honestos: R2 identidade (D3),
  R5 proxy (D6), R6 ledger em memória (D4), R7 scan não é DLP (D4),
  R9 DNS rebinding em URL customizada opt-in, R17 sem `__Host-`, R19 digest,
  R20 `src/app.js` monolítico/busca síncrona.
- **`npm test` 88/88** (era 58/58 no CI `b8efda4`), lint limpo,
  `validate:traceability` OK. `format:check` segue falhando em 19 arquivos
  (docs/dataset pré-existentes); sem reformatação em massa.

## Gates reavaliados

| Gate                  | Estado      | Justificativa                                                                                                                                     |
| --------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| G0 baseline           | PARTIAL     | Baseline e caracterização ok; SCA local 403 e browser real pendentes.                                                                             |
| G1 segurança imediata | PARTIAL     | Sanitização/CSP/headers/CSRF provados (DAST+DOM); XSS/CSP em navegador real pendentes.                                                            |
| G2 fundação/CI        | PARTIAL     | CI verde só no estado `b8efda4`; CI novo, reconciliação de workflow/branch (abaixo), `format:check` (19 arquivos) e proteção de `main` pendentes. |
| G3 sessões/identidade | PARTIAL     | Sessões/ACL/papéis/curadoria locais; OIDC e persistência pendentes (D3/D4).                                                                       |
| G4a gateway           | PARTIAL     | Gateway completo local (orçamento/retry/circuit/fallback/tools); ledger em memória, usage real pendente.                                          |
| G4 evals              | PARTIAL     | Fake 300/300 e dataset materializado (IDs duplicados a corrigir); avaliação real não autorizada (D7).                                             |
| G5 operação/Docker    | PARTIAL     | Dockerfile/runbook/runtime simulado; build/scan/digest não executados.                                                                            |
| G6 publicação         | **BLOCKED** | Sem deploy por decisão (D6=A), sem validação externa completa, risco Vercel aberto até ação de Fernando. Não production-ready.                    |
| G7a conhecimento      | PARTIAL     | Catálogo/ACL/citações locais verificados; sem persistência/OIDC.                                                                                  |
| G7b RAG               | PARTIAL     | BM25 com benchmark sintético; sem corpus/modelo semântico real.                                                                                   |
| G7c agentes           | PARTIAL     | Agentes versionados/templates/políticas locais; registro em memória.                                                                              |
| G7d UX                | PARTIAL     | Conversas/streaming/feedback/export + DOM/axe jsdom; sem navegador real/leitor de tela.                                                           |
| G7 provedores         | PARTIAL     | Adaptadores desabilitados por padrão, contrato mock; sem chamada real nem ADR aprovado.                                                           |

Nenhum gate é PASS integral: todos têm residual externo ou de decisão
registrado. Isso é deliberado, não pessimismo — os subitens locais estão
provados nas evidências acima.

## Risco: preview automático da Vercel (configuração intocada)

Análise completa em `DECISIONS-D1-D10.md` (seção própria). Resumo: existe
integração que pode gerar preview público a cada push/PR sem decisão de
deploy (D6 = sem deploy, G6 BLOCKED); env herdada poderia ativar provedor
real (mitigado por R1: chave sozinha não ativa mais o Gemini, mas
`LLM_PROVIDER`/`ENABLE_REAL_PROVIDERS`/orçamento em env de preview
continuam perigosos); estado em memória é incompatível com serverless
(sessões/ledger/rate limits por instância — preview não valida o app e pode
mascarar defeitos); build a cada push expõe superfície e consome cota.
**Nenhuma configuração foi alterada nesta missão** (não há `vercel.json` no
repo). Recomendação registrada para Fernando: desligar previews automáticos
(ou deploy só sob demanda) + higiene de deployments/envs antigos.

## Trecho de workflow CI pendente para Fernando (consolidado aqui)

**Não editar `.github/workflows` nesta missão.** Dois fatos antes do trecho:

1. O `ci.yml` **local** (job `test`+`security`, actions `@v4`, Node 22,
   `format:check`, audit com `continue-on-error`) **regride** em relação ao
   workflow remoto de Fernando (`5caaab2`: actions pinadas por SHA, Node 24,
   env fake explícita, filtros de branch, audit bloqueante). Não substituir
   o remoto pelo local.
2. A branch local divergiu da remota (merge-base `65f93f2`; ~40 commits
   locais vs ~70 commits snapshot remotos) e `format:check` falha em 19
   arquivos. Reconciliar branch + decidir a dívida de formatação antes de
   qualquer push; push/merge seguem sem autorização nesta rodada.

Trecho **aditivo** aos jobs existentes do workflow remoto (não substitui o
job `validate` atual), para Fernando colar/revisar quando autorizar:

```yaml
e2e:
  name: E2E DOM + Playwright (fake)
  runs-on: ubuntu-24.04
  timeout-minutes: 15
  permissions:
    contents: read
  env:
    CI: "true"
    LLM_PROVIDER: fake
    ENABLE_REAL_PROVIDERS: "false"
    ENABLE_OLLAMA: "false"
    MAX_TOKENS_PER_DAY: "0"
    FALLBACK_PROVIDERS: ""
  steps:
    - name: Checkout
      uses: actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803 # v6
      with:
        persist-credentials: false
    - name: Setup Node.js
      uses: actions/setup-node@249970729cb0ef3589644e2896645e5dc5ba9c38 # v6
      with:
        node-version: "24"
        package-manager-cache: false
    - run: npm ci --ignore-scripts --no-audit --no-fund
    - run: npm run test:e2e:dom
    - run: npm run test:a11y
    - name: Instalar Chromium do Playwright
      run: npx playwright install --with-deps chromium
    - run: npm run test:e2e
    - name: Artefatos do Playwright em caso de falha
      if: failure()
      uses: actions/upload-artifact@v4 # pinar por SHA ao adotar
      with:
        name: playwright-test-results
        path: test-results/
        retention-days: 7
security:
  name: SAST/secret/SBOM/DAST/carga (fake)
  runs-on: ubuntu-24.04
  timeout-minutes: 15
  permissions:
    contents: read
  env:
    CI: "true"
    LLM_PROVIDER: fake
    ENABLE_REAL_PROVIDERS: "false"
    ENABLE_OLLAMA: "false"
    MAX_TOKENS_PER_DAY: "0"
    FALLBACK_PROVIDERS: ""
  steps:
    - name: Checkout (histórico completo p/ secret scan)
      uses: actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803 # v6
      with:
        fetch-depth: 0
        persist-credentials: false
    - name: Setup Node.js
      uses: actions/setup-node@249970729cb0ef3589644e2896645e5dc5ba9c38 # v6
      with:
        node-version: "24"
        package-manager-cache: false
    - run: npm ci --ignore-scripts --no-audit --no-fund
    - run: npm audit
    - run: npm run security:sast
    - run: npm run security:secret
    - run: npm run sbom && git diff --exit-code docs/engineering/evidence/sbom.cdx.json
    - run: npm run security:runtime
    - run: npm run security:dast
    - run: npm run security:load
```

Docker build/scan fica fora até haver decisão de release/digest (M120).
CodeQL (M118), secret scanning/push protection (M119) e proteção de `main`
são configuração administrativa do GitHub (D9), não trecho de workflow.

## Waves W7–W11 (resumo; detalhe no EXECUTION_LOG)

| Wave            | Entrega                                                                                                                                                                                               | Gate        |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| W7 conhecimento | Catálogo com proveniência/SHA-256/dedupe/versões+restore, ACL antes da inferência, citações verificáveis, tombstone/auditoria sem conteúdo. txt/md/csv; PDF/DOCX rejeitados (415) até parser isolado. | G7a PARTIAL |
| W8 RAG          | Chunking com offsets/hash, BM25 padrão por evidência, embedding hash/híbrida/rerank opt-in sem benefício medido, ACL pré-pontuação.                                                                   | G7b PARTIAL |
| W9 agentes      | Config declarativa, templates validados, versões imutáveis/rollback auditado, política por agente, saída estruturada, policy de dados.                                                                | G7c PARTIAL |
| W10 UX          | Múltiplas conversas, memória com resumo marcado não confiável, SSE com cancelamento, feedback/export/delete, painel de consumo, alvo WCAG 2.2 AA sem declarar conformidade.                           | G7d PARTIAL |
| W11 provedores  | OpenAI/Anthropic/Ollama/Gemini atrás do gateway, desabilitados por padrão (opt-in explícito, R1), contrato mock, retry/circuit/fallback governado, tools negadas.                                     | G7 PARTIAL  |

## Decisões D1–D10 aprovadas (2026-12-25, Fernando; reversíveis por nova decisão)

Aprovadas como estão, na alternativa recomendada. Detalhe, alternativas e
registro em `DECISIONS-D1-D10.md`. Em uma linha cada: D1 uso
local/privado adulto; D2 fake padrão, reais desabilitados, orçamento zero;
D3 single-user local, token ≠ identidade, multiusuário recusado sem OIDC;
D4 efêmero em memória com TTL/export/delete; D5 Node ≥22 sem dependência
nova sem avaliação; D6 sem deploy/loopback; D7 metas como referência, sem
aprovar produção; D8 BM25 local, expansão opt-in; D9 proteção de `main` e
scanners (configuração pendente de Fernando, nada remoto alterado);
D10 SCA/DAST/E2E/axe antes de qualquer exposição.

## Pendências externas restantes (fora desta missão)

1. D1–D10 aprovadas (2026-12-25). Falta Fernando executar a mitigação do
   preview Vercel (D6) — antes de qualquer exposição nova.
2. Reconciliar branch local × remota e workflow (acima); autorizar push;
   rodar CI novo com jobs `e2e`/`security`; corrigir IDs duplicados do
   dataset (M98) e decidir dívida `format:check` (19 arquivos).
3. Configuração GitHub (D9): proteção de `main`, checks obrigatórios,
   secret scanning/push protection, CodeQL/Dependabot.
4. Validação externa: Playwright em navegador real + leitor de tela,
   Docker build/scan/digest, ZAP em staging privado.
5. Só depois, se D1/D2/D7 aprovarem: eval real pequeno com teto e revisão
   humana; provedor real; persistência/OIDC/TLS conforme D3/D4/D6.
