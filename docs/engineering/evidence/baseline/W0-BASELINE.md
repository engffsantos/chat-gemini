# W0 — Evidência de baseline (25/12/2026)

Executor: Muse (missão chat-gemini), ambiente local isolado, sem credenciais reais,
sem chamadas a APIs de IA, orçamento zero. Autorização do proprietário para usar a
cópia local registrada em 25/12/2026 13h45 (America/Sao_Paulo).

## Estado do repositório

- `main` em `65f93f2127435cf596f5dae86c623c0688355d5c` ("Add files via upload"),
  histórico de 2 commits; nenhuma alteração posterior à auditoria.
- PR #2 aberto, branch `docs/engineering-roadmap-v2` em
  `a254d640f7975f7d4e2eef66b723ad83a77795c2`, 10 documentos em
  `docs/engineering/` (somente Markdown).
- Issue #1 (H2) aberta; reutilizada, sem duplicação.
- Branch local de integração `feat/engineering-roadmap-v2-implementation` criada a
  partir da `main`, incorporando os documentos do PR #2 por merge local
  (sem tocar na `main`, sem push nesta etapa).

## Verificação mecânica dos números do guia v2.1

Script de contagem sobre os documentos (regex sobre as tabelas):

- Requisitos: 122 IDs únicos M1–M122, nenhum ausente/duplicado;
  prioridades P0=53, P1=43, P2=22, P3=4. Confere.
- Épicos: 7. Histórias: 20 (H1–H20). Waves: 12 (W0–W11). Confere.
- ADRs: 15. Cenários de ameaça: 18 (T01–T18). Achados de auditoria: 17 (F01–F17).
  Confere.
- Evals planejados: 300 casos (50/30/30/20/20/50/30/30/40). Confere como plano;
  dataset ainda não materializado.
- Divergência encontrada: o manifesto declara dependências como `latest`, mas o
  lockfile registra faixas `^1.52.0`/`^17.4.2`/`^5.2.1` e nome/licença raiz
  `atividade-chat`/ISC, divergentes de `chat-gemini-txt`/MIT do projeto (achado F09).

## Dependências e instalação isolada

- Node v24.22.1, npm 10.9.4 neste ambiente.
- `npm ci --ignore-scripts --no-audit` em cópia limpa da baseline (sem
  `GEMINI_API_KEY`): sucesso, 106 pacotes instalados. Scripts de instalação
  sinalizados no lock: `@google/genai` 1.52.0 e `protobufjs` 7.5.6 (não executados
  nesta etapa, por `--ignore-scripts`).
- `npm audit --json`: **bloqueado** — endpoint de auditoria do registry respondeu
  `403 Forbidden ... policy_denied` neste ambiente. SCA completa fica pendente
  (M35 parcial); triagem documental de advisories do AUDIT.md permanece a referência,
  sem prova de alcançabilidade.

## Secret scanning local simples

- Busca por padrões de segredo (chaves Google `AIza…`, `sk-…`, `ghp_…`, blocos PEM)
  em todos os commits locais: nenhum achado. Não equivale a scanner dedicado nem
  prova ausência fora do histórico local (M2/M119 parciais; confirmação do secret
  scanning do GitHub é configuração administrativa, fora do escopo autorizado).

## Caracterização do comportamento atual (baseline)

Executado localmente com chave fictícia (`fake-not-real`), sem chamada real ao Gemini:

- Sem `GEMINI_API_KEY`: processo encerra com código 1 e mensagem
  "Erro: defina GEMINI_API_KEY no arquivo .env".
- `GET /`: 200 (página estática).
- `POST /api/chat` com `{"message":123}`: `{"error":"Mensagem inválida."}`.
- `POST /api/reset`: `{"message":"Histórico apagado."}` (histórico global, F02).
- Não testado: resposta real do modelo (proibido nesta missão), XSS em navegador,
  comportamento sob concorrência. Achados F01–F17 seguem como análise estática.

## Gate G0

PARTIAL: baseline, inventário, contagens e caracterização registrados; SCA completa
bloqueada pelo registry (403) e verificação em navegador pendente. Nenhum requisito
declarado concluído nesta wave.
