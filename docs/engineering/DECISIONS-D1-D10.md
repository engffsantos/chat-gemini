# Decisões D1–D10 — chat-gemini (aprovadas pelo proprietário)

Data: 2026-12-25 · Branch `feat/engineering-roadmap-v2-implementation`
(PR #3 draft; `main` intacta) · Estado: **D1–D10 aprovadas por Fernando
em 2026-12-25**, cada uma na alternativa recomendada (default seguro), sem
alteração. O documento mantém as alternativas e os gatilhos para revisitar.
As decisões aprovadas continuam conservadoras: nada aqui autoriza deploy,
merge, provedor real, dado real ou gasto.

## Registro de aprovação (2026-12-25)

Fernando aprovou as 10 recomendações como estão ("Aprovar as 10",
2026-12-25). Mudar qualquer uma exige nova decisão dele, registrada aqui.

| Decisão                | Alternativa aprovada                                                                              | Ação administrativa pendente de Fernando                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| D1 público             | A. Local/privado, adulto. Aula só com provedor fake ou Ollama local, nunca com chave real         | —                                                                                                           |
| D2 modelo/orçamento    | A. Fake padrão, reais desabilitados, orçamento zero                                               | —                                                                                                           |
| D3 identidade          | A. Single-user local; token não é identidade; OIDC só quando houver mais de uma pessoa            | —                                                                                                           |
| D4 dados               | A. Efêmero em memória, TTL curto, export/delete; banco só com retenção escrita                    | —                                                                                                           |
| D5 runtime/deps        | A. Node ≥22 + JS ESM, nenhuma dependência nova sem avaliação                                      | —                                                                                                           |
| D6 hospedagem/SLO      | A. Sem deploy, loopback; preview automático não conta como staging                                | Desligar previews automáticos da Vercel (mitigação 1, ou 2) e higiene de deployments/envs (mitigação 5)     |
| D7 evals               | A. Metas como referência, evals fake como base; eval real só antes de usuário externo             | —                                                                                                           |
| D8 expansão            | A. BM25 local, agentes opt-in, tools negadas                                                      | —                                                                                                           |
| D9 GitHub/CI           | A. `main` protegida, checks obrigatórios, secret scanning/push protection, Dependabot             | Configurar no GitHub: proteção de `main`, checks obrigatórios, secret scanning, push protection, Dependabot |
| D10 advisories/browser | A. Secret scanning → SCA → E2E navegador → axe/leitor de tela → DAST, antes de qualquer exposição | Executar a validação externa antes de qualquer exposição                                                    |

As ações administrativas da última coluna são configuração do proprietário
no GitHub e na Vercel e **não foram executadas** nesta branch.

## Fontes e método

As definições D1–D10 já estavam enumeradas nos documentos existentes e
foram reconstruídas deles, sem inventar escopo novo:

- `FINAL_ENGINEERING_REPORT.md` — tabela "Defaults seguros adotados para
  D1–D10" e classificação honesta (gates PARTIAL, não production-ready,
  traceability 13 VERIFIED / 88 IMPLEMENTED_UNVERIFIED / 21 PENDING).
- `IMPLEMENTATION_STATE.yaml` — `decisions_pending` D1–D10 e gates.
- `ADRS.md` (ADR-001…015, propostas), `THREAT-MODEL.md`,
  `ARCHITECTURE.md`, `OPERATIONS.md`, `PROVIDERS.md`, `ROADMAP.md`.

A revisão de código do Apêndice A é independente e somente leitura
(`src/`, `server.js`, `public/`): achados para o coordenador corrigir,
sem correção nesta frente. "Default local" nas severidades significa:
loopback `127.0.0.1`, provedor fake, sem token, single-user — o modo em
que o código roda hoje sem configuração adicional.

## Resumo das recomendações

| Decisão                | Recomendação (default seguro atual)                      | Gatilho para revisitar                                     |
| ---------------------- | -------------------------------------------------------- | ---------------------------------------------------------- |
| D1 público             | Local/privado, adulto, sem exposição pública             | Piloto com terceiros definido e termos revisados           |
| D2 modelo/orçamento    | Fake padrão, reais desabilitados, orçamento zero         | Modelo GA + preço registrado + teto + evals autorizados    |
| D3 identidade          | Single-user local; token ≠ identidade; sem multiusuário  | Necessidade real de >1 pessoa → OIDC                       |
| D4 dados               | Efêmero em memória, TTL curto, export/delete             | Persistência só com retenção/backup/privacidade formais    |
| D5 runtime/deps        | Node ≥22, JS ESM, nenhuma dependência nova sem avaliação | PDF/DOCX/vetores com parser isolado e licença checada      |
| D6 hospedagem/SLO      | Sem deploy; loopback                                     | Staging privado com TLS, SLO/RPO/RTO e ambientes separados |
| D7 evals               | Metas como referência; fake/sintético; gate humano       | Eval real pequeno, com teto e revisão humana               |
| D8 expansão            | BM25 local; agentes/provedores opt-in; sem tools         | Benchmark em corpus real mostrando ganho                   |
| D9 GitHub/CI           | Proteção de `main`, checks obrigatórios, scanners        | Configuração administrativa aprovada por Fernando          |
| D10 advisories/browser | SCA/DAST/E2E/axe antes de qualquer exposição             | Evidência verde no SHA candidato                           |

---

## D1 — Público-alvo e elegibilidade

**Pergunta:** quem pode usar, em que contexto, com que idade e termos?
Fonte: FINAL (D1), THREAT-MODEL (termos Gemini: API clients não devem ser
direcionados a menores de 18; tier unpaid pode usar conteúdo para melhoria
e revisão humana), ADR-011.

| Alternativa                                     | Vantagens                                                                      | Desvantagens / riscos                                                                                                                                               |
| ----------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Local/privado adulto (recomendada agora)** | Zero exposição; compatível com fake e dados sintéticos; nenhuma obrigação nova | Não valida uso por terceiros; valor limitado a estudo/demo                                                                                                          |
| B. Piloto fechado com convidados adultos        | Feedback real controlado; escopo de suporte pequeno                            | Exige D3 (identidade), D4 (aviso/retenção), D6 (TLS), termos próprios e canal de suporte                                                                            |
| C. Uso em aula (SENAI)                          | Valor pedagógico direto; ambiente conhecido                                    | Turmas podem ter menores → Gemini API inadequado pelos termos; exige fake/local ou provedor com termos próprios, autorização institucional e cuidado LGPD redobrado |
| D. Público aberto / SaaS                        | Alcance e possível receita                                                     | Muda o produto: identidade, abuso, custo, suporte, LGPD, SLO — nada disso está pronto (G6 não aprovado)                                                             |

**Aprovado por Fernando em 2026-12-25:** alternativa A (local/privado adulto; aula só com fake/Ollama local).

**Recomendação:** A até existir uma razão concreta para B. C só com
fake/Ollama local e material sintético, nunca com chave real em sala.
**Se Fernando decidir diferente:** B/C/D reabrem D2–D7 e D10 como
pré-requisitos (não como follow-ups) e exigem revisão de termos do
provedor e aviso de privacidade antes do primeiro usuário externo.

## D2 — Modelo GA e orçamento real

**Pergunta:** qual modelo, com que preço, teto e autorização de gasto?
Fonte: FINAL (D2), PROVIDERS.md, ADR-006/008/010. Hoje: fake padrão;
OpenAI/Anthropic/Ollama desabilitados por padrão; orçamento de tokens
zero bloqueia provedor pago no gateway; preço desconhecido = custo
`null`, nunca inventado.

| Alternativa                                                 | Vantagens                                                                    | Desvantagens / riscos                                                                                            |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **A. Fake + orçamento zero (recomendada agora)**            | Custo zero garantido; testes/evals reproduzíveis; nenhum dado sai da máquina | Não mede qualidade real; respostas são simuladas e precisam estar rotuladas (já estão)                           |
| B. Um provedor real (ex.: Gemini GA) com teto diário/mensal | Qualidade real mensurável; um só contrato/termos para revisar                | Gasto real, dados saem, exige preço registrado, allowlist, evals e monitoramento de cota                         |
| C. Múltiplos provedores com fallback                        | Resiliência e comparação                                                     | Multiplica termos, preços, superfícies de vazamento e custo de retry/fallback; fallback pode cobrar duas vezes   |
| D. Ollama local                                             | Sem custo de API e sem egress se loopback                                    | Qualidade/hardware locais limitados; modelo local também precisa de evals; endpoint remoto vira risco SSRF/custo |

**Aprovado por Fernando em 2026-12-25:** alternativa A (fake + orçamento zero).

**Recomendação:** A; migrar para B (um provedor só) apenas com: modelo GA
explícito na allowlist, preço/tier registrados no catálogo, teto em
tokens **e** em moeda, alerta de cota e evals do D7 aprovados.
**Se decidir diferente:** C exige autorização de dados por provedor (o
fallback não pode enviar a outro provedor o que só foi autorizado para
um); D exige benchmark de hardware/qualidade antes de prometer uso.

## D3 — Identidade (OIDC ou login local)

**Pergunta:** como pessoas se autenticam e como papéis são atribuídos?
Fonte: FINAL (D3), ADR-004, THREAT T04. Hoje: loopback sem token = admin
local single-user; `APP_ACCESS_TOKEN` = papel local sem admin;
`APP_ADMIN_TOKEN` separado = admin; modo compartilhado/multiusuário é
recusado na configuração em vez de simulado.

| Alternativa                                             | Vantagens                                                                        | Desvantagens / riscos                                                                                                                                                      |
| ------------------------------------------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Single-user local (recomendada agora)**            | Simples e honesto; nenhuma identidade falsa; ACL/papéis já existem para o futuro | Não atende equipe/alunos; quem tem acesso à máquina tem admin                                                                                                              |
| B. Token compartilhado como "login de equipe"           | Zero implementação                                                               | **Não é identidade**: todos compartilham o principal `access-user` (ver achado R2), sem revogação individual, sem auditoria por pessoa — não recomendado como multiusuário |
| C. OIDC com provedor maduro (Google/Microsoft/Keycloak) | Identidade, revogação e papéis reais; caminho para piloto B do D1                | Integração, segredos de cliente, testes de fluxo e operação de contas                                                                                                      |
| D. Login próprio (usuário/senha no app)                 | Sem dependência externa                                                          | Criptografia, reset, MFA e abuso viram responsabilidade do projeto — ADR-004 já desaconselha                                                                               |

**Aprovado por Fernando em 2026-12-25:** alternativa A (single-user local).

**Recomendação:** A agora; C quando D1 sair de A. Nunca apresentar B como
multiusuário. **Se decidir diferente:** D só com biblioteca madura e
revisão de segurança dedicada; B só como barreira temporária de rede
privada, documentada como tal, com rotação do token a cada saída de pessoa.

## D4 — Dados, retenção e privacidade

**Pergunta:** o que é guardado, por quanto tempo, com que direitos?
Fonte: FINAL (D4), THREAT-MODEL (inventário), ADR-005/011/012. Hoje:
efêmero em memória, TTL curto, export/delete da sessão, sem backup;
logs mínimos sem conteúdo; PII detectada mas não bloqueada (achado R7).

| Alternativa                                   | Vantagens                                                     | Desvantagens / riscos                                                                                             |
| --------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **A. Efêmero em memória (recomendada agora)** | Superfície mínima; restart apaga; coerente com dado sintético | Perde histórico/catálogo/agentes no restart; sem auditoria durável                                                |
| B. SQLite local opt-in com retenção formal    | Persistência simples, um processo, backup de arquivo          | Exige classificação, prazo de retenção, purge verificável, backup cifrado + restore testado, aviso de privacidade |
| C. Banco gerenciado (Postgres/cloud)          | Escala e operação profissional                                | Custo, transferência de dados, subprocessadores e LGPD mais pesados; prematuro para uma instância                 |
| D. Telemetria/analytics de uso                | Produto orientado a dados                                     | Risco de coletar conteúdo/PII; exige consentimento e minimização — não antes de B                                 |

**Aprovado por Fernando em 2026-12-25:** alternativa A (efêmero em memória).

**Recomendação:** A; B somente junto com D1=B e com os itens do
THREAT-MODEL (controlador/operador, base legal, direitos, incidente)
respondidos por escrito. **Se decidir diferente:** qualquer persistência
sem purge/restore testados transforma "excluir meus dados" em promessa
não verificável — hoje export/delete já são parciais (achado R11).

## D5 — Runtime e dependências

**Pergunta:** versões, linguagem e o que pode entrar no projeto?
Fonte: FINAL (D5), ADR-002/003/007, `package.json` (Node ≥22, Express
5.3.0, dependências exatas, overrides de transitivas vulneráveis).

| Alternativa                                                                | Vantagens                                                                       | Desvantagens / riscos                                                                                                                                                 |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Node ≥22 + JS ESM, sem dependência nova sem avaliação (recomendada)** | Baseline estável; BM25/embeddings próprios evitam pacote pesado; lockfile exato | Sem tipos estáticos; parsers ricos (PDF/DOCX) ficam de fora                                                                                                           |
| B. Fixar Node 24 LTS e testar nele                                         | Alinha com ADR-002; janela de suporte maior                                     | Precisa CI/matriz confirmando; não misturar com outras mudanças                                                                                                       |
| C. Migrar para TypeScript gradualmente                                     | Tipos nos contratos (gateway, ACL, schemas)                                     | Mudança ampla; ganho só se começar pelos módulos críticos                                                                                                             |
| D. Adicionar parsers PDF/DOCX e/ou banco vetorial                          | Formatos que usuários pedem; busca semântica real                               | Superfície clássica de vulnerabilidade (parser, zip, XXE); exige isolamento, validação MIME/conteúdo, licença e SCA — hoje PDF/DOCX são rejeitados (415) de propósito |

**Aprovado por Fernando em 2026-12-25:** alternativa A (Node ≥22 + JS ESM, sem dependência nova sem avaliação).

**Recomendação:** A, com B como passo pequeno e isolado quando houver CI
verde. D somente com parser em processo isolado e limites de
tamanho/tempo. **Se decidir diferente:** C antes de D — tipos nos
contratos reduzem o risco de integrar parser novo no escuro.

## D6 — Hospedagem e SLO

**Pergunta:** onde roda, com que disponibilidade e recuperação?
Fonte: FINAL (D6), OPERATIONS (NFRs propostos, RPO 24h/RTO 2h candidatos
se SQLite), ADR-013. Hoje: sem deploy, loopback; estado em memória.

| Alternativa                                           | Vantagens                                                   | Desvantagens / riscos                                                                                                                              |
| ----------------------------------------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Sem deploy / loopback (recomendada agora)**      | Nenhuma exposição; custo zero; coerente com G6 não aprovado | Sem acesso remoto nem demonstração pública                                                                                                         |
| B. Staging privado (VPS/Docker, TLS, acesso restrito) | Ambiente realista para validar D3/D4/D10                    | Operação, patch, backup, monitoramento e custo recorrente; exige SLO/RPO/RTO escritos                                                              |
| C. Serverless (ex.: Vercel) como produção             | Deploy fácil, escala automática                             | **Incompatível com o desenho atual**: sessões, ledger, catálogo e rate limits em memória por instância quebram entre invocações (ver seção Vercel) |
| D. Kubernetes/multi-instância                         | Escala horizontal                                           | Prematuro; exige estado compartilhado (D4=C) e limites globais distribuídos antes                                                                  |

**Aprovado por Fernando em 2026-12-25:** alternativa A (sem deploy / loopback); mitigação do preview Vercel pendente de Fernando no painel.

**Recomendação:** A; B quando houver piloto aprovado. Não tratar preview
automático como staging (seção própria abaixo). **Se decidir diferente:**
C só depois de externalizar estado e ledger — é uma decisão de
arquitetura, não de hospedagem.

## D7 — Metas de evals para produção

**Pergunta:** que qualidade mínima, medida como, autoriza uso real?
Fonte: FINAL (D7), EVALUATION-TEST-STRATEGY, ADR-010. Hoje: evals fake
300/300 e benchmark RAG sintético — **não** são validação de modelo real;
M49/M56/M58/M99–M101/M104/M106 seguem PENDING.

| Alternativa                                                                    | Vantagens                                                         | Desvantagens / riscos                                                           |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| **A. Metas do guia como referência, sem aprovar produção (recomendada agora)** | Honesto; dataset e harness prontos para quando houver autorização | Qualidade real continua desconhecida                                            |
| B. Eval real pequeno e autorizado (teto, dataset sintético, revisão humana)    | Primeira medida real de groundedness/abstenção/citação            | Gasto e dados no provedor; exige D2 fechado e rubrica humana                    |
| C. Evals contínuos em CI com provedor real                                     | Regressão detectada cedo                                          | Custo recorrente, segredo em CI, flakiness — ADR-010 desaconselha               |
| D. Sem evals, confiar no provedor                                              | Zero esforço                                                      | Misinformação sem medida (T14); citações consultadas não provam uso pelo modelo |

**Aprovado por Fernando em 2026-12-25:** alternativa A (metas como referência; B antes de usuário externo).

**Recomendação:** A agora; B como gate obrigatório antes de qualquer
usuário externo, com metas numéricas registradas (recall@k, abstenção
correta, zero vazamento cross-user, zero segredo em saída).
**Se decidir diferente:** C só com orçamento mensal próprio e segredo
restrito; D invalida qualquer promessa de "responde com base no material".

## D8 — Expansão: RAG, multiagente e provedores

**Pergunta:** quanto de complexidade de IA entra, e em que ordem?
Fonte: FINAL (D8), ADR-007/009/014, benchmark W8 (só BM25 é padrão;
embedding hash/híbrida/rerank sem benefício medido ficam opt-in).

| Alternativa                                                                  | Vantagens                                                                  | Desvantagens / riscos                                                                                    |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| **A. BM25 local + agentes declarativos opt-in, tools negadas (recomendada)** | Medido, determinístico, custo zero; agência excessiva (T15) fora do escopo | Sem semântica real; agentes são configuração, não autonomia                                              |
| B. Embeddings reais + híbrida/rerank                                         | Recall semântico potencial                                                 | Só vale com benchmark em corpus real vencendo BM25; custo/latência e versionamento de índice             |
| C. Multiagente com ferramentas                                               | Automação ampla                                                            | Superfície de segurança nova (tool calling, confirmação, auditoria) — exige ADR próprio e D3/D4 fechados |
| D. Mais provedores por padrão                                                | Opção e redundância                                                        | Ver D2=C: termos/custo multiplicados sem ganho medido                                                    |

**Aprovado por Fernando em 2026-12-25:** alternativa A (BM25 local, agentes opt-in, tools negadas).

**Recomendação:** A; B condicionado a benchmark; C fora até piloto
validado. **Se decidir diferente:** qualquer tool futura nasce negada,
com allowlist, confirmação humana para ação externa e auditoria — nunca
"o modelo decide".

## D9 — Proteção de `main`, CI e scanners

**Pergunta:** que travas administrativas protegem o repositório?
Fonte: FINAL (D9), ADR-015, ROADMAP (G2/G6). Hoje: CI verde reportado
no commit `b8efda4`; proteção de branch/scanners são configuração do
GitHub, fora do código — **nada foi alterado remotamente nesta frente**.

| Alternativa                                                            | Vantagens                                                            | Desvantagens / riscos                                        |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------ |
| **A. `main` protegida + checks obrigatórios + scanners (recomendada)** | Merge só com CI verde e revisão; segredo/dependência detectados cedo | Fricção pequena no fluxo solo; exige configurar uma vez      |
| B. Manter como está (disciplina manual)                                | Zero configuração                                                    | Um push distraído quebra `main`; advisory passa despercebido |
| C. Automação total com auto-merge                                      | Velocidade                                                           | Contraria o gate humano do projeto (ADR-015/ROADMAP)         |

**Aprovado por Fernando em 2026-12-25:** alternativa A; configuração no GitHub pendente de Fernando.

**Recomendação:** A, incluindo: required status checks do CI, revisão
obrigatória (ou ao menos aprovação do proprietário), bloqueio de force
push, secret scanning + push protection, Dependabot/SCA, e a mitigação
do preview Vercel da seção abaixo. **Se decidir diferente:** B é
aceitável só enquanto o repositório for estritamente pessoal e sem
deploy automático a partir de `main` — o preview atual enfraquece essa
premissa.

## D10 — Advisories e validação em navegador

**Pergunta:** que validação externa é pré-requisito de exposição?
Fonte: FINAL (D10), gates G0/G1/G5 PARTIAL; PENDING M34–M36/M118/M119
(TLS, SCA, DAST, SAST, secret scanning) e E2E/axe não executados.

| Alternativa                                                                | Vantagens                                                                     | Desvantagens / riscos                                                 |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| **A. SCA + SAST + secret scanning + E2E/axe antes de expor (recomendada)** | Fecha os PENDING que bloqueiam G6; XSS/CSP/a11y verificados em navegador real | Tempo de setup; possíveis falsos positivos para triar                 |
| B. Aceitar o risco e expor só localmente                                   | Nada a fazer agora                                                            | Válido apenas com D6=A de verdade — preview público quebra a premissa |
| C. Ferramenta paga de DAST/SCA                                             | Cobertura e suporte                                                           | Custo recorrente contra orçamento zero atual; avaliar só com piloto   |

**Aprovado por Fernando em 2026-12-25:** alternativa A; validação externa pendente antes de qualquer exposição.

**Recomendação:** A na ordem: secret scanning → SCA (confirmar as
correções de dependências já aplicadas) → E2E de navegador (XSS, CSP,
login, streaming) → axe/leitor de tela → DAST em staging privado.
**Se decidir diferente:** registrar a aceitação de risco por escrito com
data e escopo (ex.: "só loopback até tal data"), para não virar exposição
silenciosa depois.

---

## Preview automático da Vercel — risco e mitigações (nada executado; ação de Fernando)

Contexto dado pelo coordenador: existe integração Vercel que gera
preview automático a partir do repositório. Esta frente **não alterou
configuração alguma**; abaixo está a análise para Fernando decidir.

### Por que é um risco neste projeto

1. **Exposição sem decisão de deploy.** D6 recomenda "sem deploy" e o
   gate G6 não está aprovado, mas cada push/PR pode gerar uma URL pública
   acessível a quem tiver o link (e links de preview vazam em logs, PRs e
   históricos). É exposição por integração, não por decisão.
2. **Variáveis de ambiente herdadas.** Se o projeto Vercel tiver
   `GEMINI_API_KEY`/`GEMINI_MODEL`/`ALLOWED_MODELS`/orçamento definidos
   (mesmo que para outro fim), o preview pode nascer com provedor real —
   agravado pelo achado R1: a presença da chave muda o provedor padrão
   para Gemini sem `ENABLE_REAL_PROVIDERS`. Tokens de acesso/admin em
   env de preview teriam o mesmo problema.
3. **Estado em memória incompatível com serverless.** Sessões, ledger de
   orçamento, catálogo, agentes e rate limits vivem no processo
   (`src/app.js`, `src/services/*`). Em preview serverless, cada
   invocação pode cair numa instância nova: login "some", orçamento
   diário zera (teto furado por restart), conversas desaparecem — o
   preview não valida o comportamento real e pode mascarar defeitos.
4. **Superfície e custo.** Build a cada push consome cota; a página
   pública expõe nome/estrutura do protótipo, pode ser indexada ou
   varrida por scanners, e qualquer vulnerabilidade futura vira URL
   testável por terceiros antes da correção.
5. **`context/` e segredos de build.** Se o build empacotar `context/`
   (como o `Dockerfile` faz) ou arquivos locais, material interno pode
   ir junto para a CDN do preview.

### Alternativas de mitigação (em ordem de preferência)

| #   | Medida                                                                                                                   | Efeito                                           | Custo / observação                                                         |
| --- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------ | -------------------------------------------------------------------------- |
| 1   | **Desligar a integração Git / previews automáticos** do projeto Vercel (ou desconectar o repositório)                    | Elimina a exposição na origem; coerente com D6=A | Perde preview de PR — que hoje não valida o app de qualquer forma (item 3) |
| 2   | Manter integração, mas **desabilitar deploy da branch** (`git.deploymentEnabled` no `vercel.json` ou Ignored Build Step) | Preview só quando Fernando pedir                 | Configuração no repo; precisa ser commitada e revisada                     |
| 3   | **Deployment Protection** (Vercel Authentication/SSO ou senha de preview)                                                | URL continua existindo, mas exige login          | Disponibilidade depende do plano; ainda há build/custo e env herdada       |
| 4   | **Env vars só em Production**, preview sem nenhuma chave/token (fake forçado)                                            | Preview vira vitrine inofensiva                  | Não resolve exposição da UI/código; exige auditar envs atuais              |
| 5   | Apagar deployments de preview antigos e rotacionar qualquer segredo que já tenha estado em env de preview                | Fecha vazamento passado                          | Ação manual no painel; registrar o que foi rotacionado                     |
| 6   | Header `X-Robots-Tag: noindex` em preview                                                                                | Reduz indexação                                  | **Não é controle de acesso**; só complemento                               |
| 7   | Branch protection + aprovação obrigatória antes de merge (D9)                                                            | Reduz o que chega a `main`/produção              | Não impede preview de branch/PR                                            |

**Recomendação:** 1 (ou 2, se Fernando quiser preview sob demanda) +
5 como higiene imediata + 4 se algum preview continuar existindo.
Nenhuma medida foi executada nesta frente; todas são configuração
administrativa do proprietário.

---

## Apêndice A — Revisão independente de código (somente leitura)

Escopo lido: `server.js`, `src/app.js`, `src/config.js`,
`src/providers/{catalog,factory,fake,gemini,http-providers}.js`,
`src/services/{agents,context,conversations,gateway,knowledge,policy,
prompt,retrieval,sessions}.js`, `public/{index.html,app.js}`,
`package.json`, `Dockerfile`. Nenhum código foi corrigido aqui.
Severidade considera o **default local** (loopback + fake + single-user)
e, quando relevante, o cenário com token/compartilhado ou exposto.

### Pontos fortes confirmados na leitura

Fail-closed consistente (provedores reais desabilitados, orçamento zero
bloqueia pago, allowlist de modelos, multiusuário recusado sem OIDC);
CSP sem CDN com Marked/DOMPurify locais e usuário sempre texto puro;
CSRF por sessão + Origin em POST + Host allowlist anti-DNS-rebinding;
ACL antes da pontuação do RAG com estatísticas só do pool autorizado;
citações como fontes _consultadas_ verificáveis por offset/hash;
anti-SSRF com redirect proibido e cap de resposta; segredos nunca em
log/locals; exclusão sem ressurreição de conversa; streaming rotulado
como simulado. Os achados abaixo são residuais sobre essa base.

### Achados

| ID  | Sev.                     | Achado (arquivo:linha)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Explorável no default local?                                                    | Recomendação                                                                                                                                                                           |
| --- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | **Alta** (condicional)   | Gemini escapa dos gates dos demais reais: `src/config.js:22` escolhe `gemini` automaticamente se `GEMINI_API_KEY` existir, sem `ENABLE_REAL_PROVIDERS` (só OpenAI/Anthropic, `config.js:32`); fallback Gemini idem (`config.js:47-55`). Mitigado por allowlist (`src/providers/catalog.js:79`) e orçamento zero no gateway, mas presença de chave em env (ex.: preview Vercel) muda a intenção do operador. `ALLOW_PREVIEW_MODEL` (`config.js:63`) é morto: o catálogo bloqueia preview sempre (`catalog.js:73`) | Não (fake sem chave); sim se env herdada tiver chave+modelo+allowlist+orçamento | Exigir `LLM_PROVIDER=gemini` explícito (nunca inferir da chave) e o mesmo opt-in dos outros reais; validar chave/modelo de fallbacks na config; remover ou ligar `ALLOW_PREVIEW_MODEL` |
| R2  | **Alta** (compartilhado) | Principal colapsado: todo portador do token de acesso é `access-user` (`src/app.js:238`), dono dos documentos que qualquer outro portador ingeriu — pode listar/excluir/restaurar documento "alheio" (`src/services/knowledge.js:130-135,392-403`). Conversas são isoladas por sessão, conhecimento não                                                                                                                                                                                                          | Não (single-user); sim com token compartilhado                                  | Documentar como não-multiusuário (já é a intenção) e, no caminho OIDC (D3), trocar `principalId` por identidade real; até lá, considerar restringir ingestão/exclusão a admin (R3)     |
| R3  | **Média-Alta**           | Qualquer autenticado `local` ingere no catálogo e define `classification`/`acl` arbitrários, inclusive `public` ou ACL `roles:["local"]` (`src/app.js:636-660`; `knowledge.js:141-148` só barra ingerir em nome de outro). É envenenamento persistente do RAG de todos (prompt injection via documento) e `classification` é só rótulo: `confidential` com ACL `local` é legível por todos (`knowledge.js:130-135`)                                                                                              | Não (o único usuário é admin); sim com acesso compartilhado                     | Ingestão/curadoria só admin (ou papel `curator`); classificação mínima por papel; ACL validada contra papéis conhecidos                                                                |
| R4  | Média                    | Rate limit de criação de sessão é contornável: só vale sem cookie (`src/app.js:214`); enviar `cg_session` inválido a cada request cria sessão nova sem limite, com churn de `Map`/eviction (`src/services/sessions.js:40-54`)                                                                                                                                                                                                                                                                                    | Parcial (loopback, impacto local); sim se exposto                               | Limitar criação por IP independente de cookie; não criar sessão para cookie inválido repetido                                                                                          |
| R5  | Média                    | `ipHits` cresce sem poda de chaves (`src/app.js:105-112`): cada IP/bucket fica para sempre — DoS de memória com muitos IPs (IPv6). Sem `trust proxy`, atrás de proxy/Vercel todos dividem o IP do proxy: login 5/min vira trava global                                                                                                                                                                                                                                                                           | Não; sim exposto/atrás de proxy                                                 | Podar chaves expiradas e capar o `Map`; decidir proxy confiável explicitamente (D6) em vez de herdar                                                                                   |
| R6  | Média                    | Orçamento é estimativa furável e punitiva: `chars/4` subestima PT/código e ignora reasoning (`src/services/prompt.js:69`, `gateway.js:205`); estouro só é somado depois (`gateway.js:124`); reserva de tentativa falha nunca é liberada (`gateway.js:87-93`) — erro de cota queima o dia; ledger em memória zera no restart/multi-instância; Ollama remoto é isento (`gateway.js:88`)                                                                                                                            | Não (fake isento, custo zero); sim com provedor real                            | Estimativa conservadora por modelo, liberar reserva em falha sem usage, persistir ledger (D4) e tratar Ollama remoto como custo                                                        |
| R7  | Média                    | PII não bloqueia nem avisa: só segredo barra a entrada (`src/services/policy.js:58-65`); CPF/e-mail/telefone/cartão seguem para o provedor e para a conversa/exportação, e `findings` de PII é ignorado em `src/app.js:308-316`. Padrões de segredo têm bypass fácil (query string `?key=`, Basic auth, segredo partido) — é defesa em profundidade, não garantia                                                                                                                                                | Parcial (dado fica local no fake); sim com provedor real                        | Avisar/bloquear PII antes de provedor real (D4), registrar só tipo/contagem; não vender o scan como DLP                                                                                |
| R8  | Média                    | Timeout não cancela trabalho subjacente: `Promise.race` rejeita mas a chamada continua se o provedor ignorar o abort, e `inFlight` é liberado (`src/services/gateway.js:108-147,225-227`) — teto de concorrência e custo furados. Chat não-stream nem liga abort ao disconnect (`src/app.js:447-452`)                                                                                                                                                                                                            | Não (fake instantâneo); sim com real lento                                      | Contar a vaga até a promise assentar; ligar `res.on("close")` também no `/api/chat`                                                                                                    |
| R9  | Média                    | Anti-SSRF só olha o hostname literal (`src/providers/http-providers.js:12-57`): hostname público que resolve para IP privado (DNS rebinding/TOCTOU) passa; `isPrivateHost` bloqueia domínio legítimo começando com `fc`/`fd` e não cobre IPv4-mapped IPv6                                                                                                                                                                                                                                                        | Não (custom URL é opt-in); sim com `ALLOW_CUSTOM_PROVIDER_URL=true`             | Resolver DNS e validar IPs resultantes (ou allowlist de hosts); corrigir heurística IPv6                                                                                               |
| R10 | Média                    | Catálogo pode derrubar o chat de todos: `syncDocuments` roda a cada chat com o catálogo inteiro e lança `INDEX_LIMIT` acima de 20k chunks (`src/app.js:341`, `src/services/retrieval.js:127-148`) — documento não autorizado conta para o limite. Estratégia `integral` ignora `ragTopK` e manda todos os chunks ao prompt (`retrieval.js:220-221`)                                                                                                                                                              | Parcial (precisa encher o catálogo); sim compartilhado                          | Limite por dono/ACL antes do índice global; teto duro de chunks/chars também em `integral`                                                                                             |
| R11 | Média                    | Export/delete parciais: `/api/export` e `DELETE /api/my-data` cobrem conversas/feedback, não documentos/agentes/auditoria do dono (`src/app.js:561-569`); título da conversa guarda a 1ª mensagem crua (`src/services/conversations.js:99-100`)                                                                                                                                                                                                                                                                  | Parcial (promessa maior que a entrega)                                          | Nomear o escopo na UI ou incluir conhecimento/agentes; redigir título                                                                                                                  |
| R12 | Média                    | `agente.txt` só é lido na subida: `createApp` publica o agente uma vez (`src/app.js:74-83`) e o chat ignora `systemInstruction` recarregada (`app.js:319-321`) — editar o arquivo exige restart, e agente inválido na subida deixa o chat em 404 até reiniciar. Seed rejeitado (ex.: segredo) gera auditoria a cada chat e expulsa eventos reais do cap de 1000 (`knowledge.js:285-292`)                                                                                                                         | Sim (qualidade/operação local)                                                  | Recarregar agente quando o hash do contexto mudar; auditar rejeição de seed uma vez por hash                                                                                           |
| R13 | Média                    | Versão de documento pode colidir: nova versão é `activeVersion+1` (`knowledge.js:216-219`); após restaurar v1 de 3, o próximo ingest cria outra "v2" e `versions.find` fica ambíguo. Dedupe com outro `id` sobrescreve `byHash` e o `delete` de um apaga o índice/tombstone do outro (`knowledge.js:189-195,245,392-403`)                                                                                                                                                                                        | Sim (integridade local, sem atacante)                                           | Versão = `max+1` (como agentes); `byHash` só remover se apontar para o próprio doc                                                                                                     |
| R14 | Baixa-Média              | Resumo de memória vira mensagem `user` crua, sem neutralização de delimitadores (`src/app.js:360-363`, `conversations.js:183-206`): saída antiga do modelo é promovida a instrução do usuário; `summaryVersion` incrementa a cada chamada, mesmo sem mudança                                                                                                                                                                                                                                                     | Parcial (prompt injection de si mesmo)                                          | Rotular/delimitar o resumo como dado e só versionar quando mudar                                                                                                                       |
| R15 | Baixa-Média              | Host allowlist quebra IPv6: `"[::1]:3000".split(":")[0]` é `"["`, nunca casa com `::1` (`src/app.js:137-147`); `ALLOWED_HOSTS` não é normalizado para minúsculas. Origin só é checado em POST, não em DELETE (`app.js:148`)                                                                                                                                                                                                                                                                                      | Sim (disponibilidade em `::1`)                                                  | Parsear Host com `URL`/regex IPv6; normalizar allowlist; checar Origin em todo método mutante                                                                                          |
| R16 | Baixa-Média              | Frontend: feedback usa o `currentConversationId` global no clique, podendo avaliar a conversa errada (`public/app.js:82-99`); citações não são persistidas na mensagem, somem ao recarregar (`src/app.js:401-405` × `public/app.js:169-170`); token de login não é limpo do campo após enviar (`public/app.js:342-362`); streaming atualiza `aria-live` palavra a palavra                                                                                                                                        | Sim (qualidade/a11y local)                                                      | Capturar o id da conversa na criação do botão; persistir citações redigidas; limpar token; anunciar só a resposta final                                                                |
| R17 | Baixa                    | Sessão: cookie `Max-Age` fixo não acompanha o TTL deslizante do servidor (`src/services/sessions.js:70-82,117-129`) — usuário ativo é deslogado no prazo do cookie; logout limpa cookie sem `Secure` (`src/app.js:713-718`); sem prefixo `__Host-`/`SameSite=Strict`                                                                                                                                                                                                                                             | Parcial                                                                         | Renovar cookie em atividade autenticada; mesmos atributos ao limpar                                                                                                                    |
| R18 | Baixa                    | Config sem tetos: `intEnv` aceita `PORT=99999`, `MAX_SESSIONS`/`MAX_OUTPUT_TOKENS`/`LLM_TIMEOUT_MS` gigantes (`src/config.js:7-13,113-127`); `listen` sem handler de erro (`server.js:14`) derruba o processo com stack                                                                                                                                                                                                                                                                                          | Parcial (erro do operador)                                                      | Faixas por variável e erro de bind tratado                                                                                                                                             |
| R19 | Baixa                    | Docker nasce quebrado/inseguro por padrão: `HOST=0.0.0.0` exige tokens+HTTPS que a imagem não tem (fail-closed, mas healthcheck nunca passa sem env), `COPY context` embute material na imagem, base sem digest (`Dockerfile:2-12`)                                                                                                                                                                                                                                                                              | Não (sem deploy)                                                                | Documentar env obrigatória ou bind loopback na imagem; `.dockerignore` para `context/` sensível; digest no release (já é M120)                                                         |
| R20 | Baixa                    | Qualidade/arquitetura: `src/app.js` concentra rotas+orquestração (768 linhas) com validação ad hoc por rota e formatos de erro inconsistentes; busca/embeddings síncronos no event loop (BM25/semântica sobre até 20k chunks, `retrieval.js:172-214`) travam `/health` sob carga; frontmatter de agente não aceita CRLF (`src/services/agents.js:35`) e vira prompt cru; schema estruturado ignora `pattern`/min/max (`agents.js:331-363`)                                                                       | Parcial (latência local)                                                        | Extrair rotas/validação compartilhada quando mexer; medir p95 antes de otimizar; aceitar `\r\n`; documentar o subconjunto de schema                                                    |

### O que esta revisão não fez

Não corrigiu código, não rodou provedor real, não alterou GitHub/Vercel
e não revalidou os números reportados pela missão (58/58 testes, CI
verde, evals fake 300/300, traceability) — eles são citados como
reportados. E2E de navegador, axe, SCA/DAST/SAST e build/scan Docker
continuam pendentes (D10) e podem revelar achados que leitura estática
não vê.

## Próximos passos sugeridos ao coordenador

1. Fernando decide D1–D10 (ou confirma os defaults) e a mitigação do
   preview Vercel — antes de qualquer exposição nova.
2. Correções R1–R5 e R12–R13 como pacote pequeno com testes de regressão
   (são os de maior impacto/esforço baixo).
3. R6–R11 entram no gate de "antes de provedor real/piloto" (D2/D4/D7).
4. D9/D10 (proteção de `main`, scanners, E2E/axe) antes de G6.

## Apêndice B — Correções R1–R20 aplicadas (2026-12-25, local, sem push)

Pacote de correções da revisão do Apêndice A, com testes de regressão
(`tests/review-*.test.js`, `tests-dom/review-r16.dom.test.js`). Nenhuma
decisão D1–D10 foi tomada por este pacote: defaults seguros mantidos
(fake, loopback, single-user, orçamento zero, sem deploy).

| ID  | Status                      | O que mudou / residual                                                                                                                                                                                                                                                                             |
| --- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | **Corrigido**               | `LLM_PROVIDER` nunca é inferido da chave; Gemini (primário e fallback) exige `ENABLE_REAL_PROVIDERS=true` como os demais reais; fallback valida chave/modelo na config; `ALLOW_PREVIEW_MODEL` removido (preview bloqueado sem opt-in).                                                             |
| R2  | **Mitigado / residual D3**  | Curadoria só admin (ver R3), então `access-user` não é mais dono de documentos ingeridos via API. Residual: token compartilhado continua sendo um único principal — identidade por pessoa, revogação individual e auditoria por pessoa exigem OIDC (D3). Não usar como multiusuário.               |
| R3  | **Corrigido**               | Ingestão só admin; ACL só aceita papéis/principais conhecidos; `confidential` só dono/admin (ACL de papel não abre).                                                                                                                                                                               |
| R4  | **Corrigido**               | Rate limit conta toda criação de sessão, inclusive com cookie inválido/expirado.                                                                                                                                                                                                                   |
| R5  | **Corrigido / residual D6** | `ipHits` com poda oportunista + teto (já havia teto da Frente B); `trust proxy` explicitamente desligado. Residual: atrás de proxy/Vercel todos dividem o IP do proxy nos limites — decidir proxy confiável é D6, não ligar `trust proxy` sem proxy que saneie `X-Forwarded-For`.                  |
| R6  | **Mitigado / residual D4**  | Estimativa conservadora chars/3; reserva liberada em falha sem usage (timeout com chamada viva cobra/libera ao assentar); Ollama remoto consome orçamento. Residual: ledger em memória zera em restart/multi-instância e reasoning não é estimado — persistir ledger é D4.                         |
| R7  | **Mitigado / residual D4**  | PII detectada bloqueia envio a provedor externo e avisa no fake (`policyFindings` tipo/contagem); padrões novos: segredo em query string e Basic auth. Residual: scan é defesa em profundidade, não DLP (segredo partido/ofuscado passa); aviso de privacidade formal é D4.                        |
| R8  | **Corrigido / residual**    | Vaga de concorrência só libera quando a promise do provedor assenta; `/api/chat` aborta no disconnect. Residual: provedor que nunca assenta segura a vaga (tradeoff deliberado contra furar o teto; circuit breaker limita repetição).                                                             |
| R9  | **Mitigado / residual**     | Heurística IPv6 só para literal IPv6 (domínio `fc.*` legítimo passa); IPv4-mapped bloqueado; colchetes normalizados. Residual: DNS rebinding/TOCTOU (hostname público resolvendo para IP privado) não é resolvido sem resolução+pinning — `ALLOW_CUSTOM_PROVIDER_URL` continua opt-in de operador. |
| R10 | **Corrigido**               | Índice recebe só o pool autorizado do principal (não autorizado não conta para `INDEX_LIMIT`); `integral` com teto de 100 chunks/60k chars.                                                                                                                                                        |
| R11 | **Corrigido / residual**    | Export/delete incluem documentos/agentes do principal e nomeiam o escopo (seed de `context/` e auditoria admin fora, declarado); título redigido. Residual: auditoria não é exportável pelo próprio usuário (só admin).                                                                            |
| R12 | **Corrigido**               | `agente.txt` recarrega quando o hash do contexto muda (inválido mantém anterior e tenta de novo); seed rejeitado auditado uma vez por hash.                                                                                                                                                        |
| R13 | **Corrigido**               | Nova versão = max+1; `delete` só apaga `byHash`/tombstone se apontarem para o próprio documento.                                                                                                                                                                                                   |
| R14 | **Corrigido**               | Resumo entra como dado delimitado `<historico_resumido>` neutralizado; `summaryVersion` só incrementa quando muda.                                                                                                                                                                                 |
| R15 | **Corrigido**               | Host IPv6 `[::1]:porta` parseado; `ALLOWED_HOSTS` caixa-insensível; Origin checado em todo método mutante.                                                                                                                                                                                         |
| R16 | **Corrigido**               | Feedback captura o id da conversa da mensagem; citações persistidas e exibidas ao recarregar; token limpo do campo; streaming não anuncia palavra a palavra (anúncio final).                                                                                                                       |
| R17 | **Corrigido / residual**    | Cookie renovado em atividade autenticada (TTL deslizante alinhado); logout limpa com mesmos atributos incl. `Secure`. Residual: sem prefixo `__Host-`/`SameSite=Strict` (mudaria o fluxo de login/embedding; reavaliar em D6).                                                                     |
| R18 | **Corrigido**               | Tetos por variável de config (porta, sessões, tokens, timeout etc.); erro de bind tratado sem stack crua.                                                                                                                                                                                          |
| R19 | **Mitigado / residual D6**  | `context/` fora da imagem e do build context (montar volume + `CONTEXT_DIR`); env obrigatória já documentada no `Dockerfile`. Residual: base sem digest (M120, release) e healthcheck só passa com env de tokens/HTTPS — fail-closed deliberado.                                                   |
| R20 | **Parcial / residual**      | Frontmatter aceita CRLF; schema estruturado aplica `pattern`/min/max/tamanhos. Residual: `src/app.js` monolítico e busca síncrona no event loop — refatorar/otimizar só com medição (p95) e sem mudar comportamento; não é correção de baixo risco neste pacote.                                   |
