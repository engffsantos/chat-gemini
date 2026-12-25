# Relatório final de engenharia — chat-gemini (rascunho local)

Data: 2026-12-25 · Branch local `feat/engineering-roadmap-v2-implementation`
· Baseline `main` 65f93f2 · **Nada foi enviado ao GitHub, sem deploy, sem
merge em main, sem chamada real de IA e sem credencial real.**

## Classificação honesta do estado

| Dimensão | Estado | Evidência / limite |
|---|---|---|
| DOCUMENTATION_COMPLETE | Parcial | Auditoria/roadmap/arquitetura/ADRs/threat model/evals/runbook/providers/este relatório existem; ADRs e decisões D1–D10 **não aprovados** pelo proprietário. |
| IMPLEMENTATION_COMPLETE | Parcial | W0–W11 implementadas localmente no escopo seguro; 21 requisitos seguem PENDING (lista abaixo). |
| LOCALLY_VERIFIED | Sim, no escopo local | 58/58 testes (`npm test`), lint limpo, evals fake 300/300, benchmark RAG sintético, cobertura de linhas 92,69% / branches 79,04% (`node --experimental-test-coverage`). |
| EXTERNAL_VALIDATION_PENDING | Sim | CI remoto, proteção de main, SCA (npm audit 403 neste ambiente), DAST/SAST/secret scanning, E2E de navegador/axe, build/scan Docker, provedor real e revisão humana **não executados**. |
| PRODUCTION_READY | **Não** | Gate G6 não aprovado; decisões D1–D10 abertas; sem TLS/hospedagem/SLO/persistência/OIDC validados. |

Rastreabilidade (`traceability.json`, validada por script): **122 requisitos
= 13 VERIFIED_COMPLETE + 88 IMPLEMENTED_UNVERIFIED + 21 PENDING.**
IMPLEMENTED_UNVERIFIED significa código + teste local sem a validação
externa/humana que o critério de aceite pede — não é "pronto".

PENDING: M34 TLS, M35 SCA, M36 DAST, M49 red teaming, M56 regressão de
prompts, M58 A/B, M94 cota por usuário, M99 groundedness, M100 relevância,
M101 alucinação, M104 regressão de modelos, M106 revisão humana, M108 OTel,
M109 alertas, M112 backup/restore, M114 privacidade, M115 termos do
provedor, M117 SBOM por commit/imagem, M118 SAST, M119 secret scanning,
M121 ambientes separados.

## Waves W7–W11 (commits locais)

| Wave | Entrega | Gate |
|---|---|---|
| W7 conhecimento | Catálogo com metadados/proveniência/SHA-256/dedupe/versões+restore, ACL antes da inferência, citações verificáveis (id/versão/hash/trecho), exclusão com tombstone e auditoria sem conteúdo. txt/md/csv seguros; **PDF/DOCX rejeitados (415), condicionais** a parser isolado + validação MIME. | G7a PARTIAL |
| W8 RAG | Chunking com offsets/hash/overlap, BM25 próprio, embeddings hash determinísticos simulados, híbrida RRF, reranking, reindexação atômica, remoção do índice, ACL pré-pontuação. Benchmark sintético (60 docs/180 chunks/60 consultas): integral recall 1/precision 0,0167/~77.745 chars; **BM25@5 recall 1/precision 0,6/~2.302 chars**; embedding 0,3333; híbrida 0,7167; híbrida+rerank 0,3333. **Só BM25 é padrão**; demais opt-in sem benefício medido. | G7b PARTIAL |
| W9 agentes | Config declarativa compatível com `agente.txt` (+frontmatter), templates `{{var}}` validados, versões imutáveis com hash/dedupe/rollback auditado, política por agente (bases∩ACL, provedores, teto, tools negadas), saída estruturada por schema local, política de dados v1 (segredo bloqueia entrada, saída redigida). | G7c PARTIAL |
| W10 UX | Múltiplas conversas isoladas por sessão, histórico, memória por tokens + resumo extrativo marcado não confiável, streaming SSE com cancelamento, feedback redigido, exportação/exclusão, painel de consumo, estados loading/erro/vazio, responsivo e acessibilidade alvo WCAG 2.2 AA **sem declarar conformidade**. | G7d PARTIAL |
| W11 provedores | OpenAI/Anthropic/Ollama atrás do gateway, **desabilitados por padrão** (fail-closed), contrato com HTTP mock local, retry limitado, circuit breaker, fallback só pré-autorizado, ferramentas negadas, catálogo de modelos com custo/privacidade (`PROVIDERS.md`). | G7 PARTIAL |

## Defaults seguros adotados para D1–D10 (reversíveis, decisão final do proprietário)

| Decisão | Default local adotado | Implicação / alternativa |
|---|---|---|
| D1 público/elegibilidade | Uso local/privado adulto, sem exposição pública | Piloto comercial/alunos exige elegibilidade, termos e revisão próprios |
| D2 modelo/orçamento | Fake padrão; reais desabilitados; orçamento zero bloqueia pago | Habilitar exige modelo GA, preço registrado, teto e evals autorizados |
| D3 identidade | Loopback sem token = admin local; token de acesso = papel local sem admin; `APP_ADMIN_TOKEN` separado = admin; modo compartilhado/multiusuário recusado sem OIDC | Multiusuário real exige OIDC/login maduro e papéis |
| D4 dados/retenção | Efêmero em memória, TTL curto, export/delete na sessão, sem backup | Persistência exige classificação, retenção formal, backup/restore e aviso de privacidade |
| D5 runtime/deps | Node ≥22, sem dependência nova nas W7–W11 (BM25/embeddings próprios) | PDF/DOCX/vetores reais só com avaliação de dependência/licença |
| D6 hospedagem/SLO | Sem deploy; loopback | VPS/staging exige TLS, SLO/RPO/RTO e ambientes separados |
| D7 metas de evals | Metas do guia como referência, sem aprovar produção | Evals reais exigem autorização, orçamento e revisão humana |
| D8 expansão | RAG BM25 local; agentes/provedores opt-in | Semântica/multiagente só com benchmark em corpus real |
| D9 GitHub/CI | Nada remoto alterado; push agrupado pendente de aprovação | Proteção de main/scanners/CI são configuração administrativa |
| D10 advisories/browser | Registrado como pendente (audit 403) | Validar SCA/DAST/E2E antes de qualquer exposição |

## Riscos residuais principais

- Identidade única local: ACL e papéis acesso/admin existem, mas não há
  contas/OIDC reais (D3); quem tem o token de acesso compartilha o papel local.
- Streaming é simulado (geração completa, entrega incremental rotulada);
  citações são fontes consultadas, sem prova de uso pelo modelo.
- Estado em memória: catálogo/agentes/conversas/ledger somem no restart (D4).
- Qualidade de IA real desconhecida: fake/evals/benchmark são sintéticos.
- Acessibilidade não auditada com axe/leitor de tela/navegador real.
- Supply chain sem SCA completa neste ambiente; Docker sem build/scan.
- `format:check` falha em documentos pré-existentes (20 arquivos, maioria
  docs); código-fonte formatado. Não foi feita reformatação em massa para
  não poluir o diff.

## Próximos passos recomendados (fora desta missão)

1. Revisão independente final do pacote local.
2. Aprovação explícita para push agrupado da branch (sem merge em main).
3. CI/scanners/proteção de main no GitHub; SCA completa; E2E de navegador.
4. Decidir D1–D10 antes de qualquer dado real, provedor real ou deploy.

## Correções da revisão independente W7–W11

A1 (principal sempre admin) mitigado localmente sem OIDC falso: papéis
explícitos por configuração/login, token admin separado do token de acesso,
exposição não-loopback exige ambos e modo compartilhado/multiusuário é
recusado. M1–M10 e B1–B9 corrigidos com testes de regressão
(`tests/review-w7-w11.test.js`, 13 testes): exclusão sem ressurreição,
variáveis fora do system com scan, fallback filtrado pela política do
agente com provedor real reportado, teto de saída do agente propagado,
caps/rate limits/índice incremental, retenção (logout/expiração/seed),
citações consultadas redigidas e verificáveis por offsets, anti-SSRF com
redirect proibido e cap de resposta, streaming simulado rotulado com
persistência só após conclusão, syncSeed sem inundar auditoria, dedupe sem
vazamento, CSV/delimitadores neutralizados, BM25 só com estatísticas
autorizadas, tipos de agente estritos com model/temperature/structured
output ligados, allowlist de modelos, scan ampliado e benchmark com
limitações explícitas. M8/M20/M21 foram rebaixados para
IMPLEMENTED_UNVERIFIED por evidência insuficiente. Residuais: identidade
real/OIDC, persistência, qualidade de modelo real, E2E/axe, SCA/CI/Docker
e decisões D1–D10 seguem pendentes — nada disso foi simulado como pronto.
