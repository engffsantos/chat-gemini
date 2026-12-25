# chat-gemini

Chat local em Node.js que responde com base nos arquivos `.txt` da pasta
`context/`: `agente.txt` define o comportamento do assistente e os demais
arquivos são a base de conhecimento. Projeto educacional/local, em evolução
guiada pelo plano de engenharia em [`docs/engineering/`](docs/engineering/).

## Requisitos

- Node.js >= 22 e npm.

## Instalação e uso (modo fake, sem custo)

```bash
npm ci --ignore-scripts
npm start
# abra http://127.0.0.1:3000
```

Por padrão (mesmo com chave presente no ambiente, sem opt-in explícito) o servidor usa um provedor **fake determinístico** que
responde a partir do contexto local — nenhuma chamada externa é feita.
Experimente: “Qual o preço do Item A?” (base demonstrativa sintética).

## Uso com Gemini real (opcional, com custo)

```bash
cp .env.example .env
# edite .env: LLM_PROVIDER=gemini, ENABLE_REAL_PROVIDERS=true, GEMINI_API_KEY,
# GEMINI_MODEL (modelo GA explícito), ALLOWED_MODELS com esse modelo e
# MAX_TOKENS_PER_DAY maior que zero (orçamento diário de tokens).
# Só a chave presente não ativa nada: sem LLM_PROVIDER o padrão é fake.
npm start
```

Aviso: conteúdo enviado a provedores externos segue os termos do provedor.
Não envie dados pessoais ou confidenciais sem avaliação prévia; ver
[`docs/engineering/THREAT-MODEL.md`](docs/engineering/THREAT-MODEL.md).

## Variáveis de ambiente

Ver [`.env.example`](.env.example): provedor/modelo, `HOST`, `PORT`,
`APP_ACCESS_TOKEN`/`APP_ADMIN_TOKEN` (acesso não concede admin; fora de
loopback ambos são obrigatórios), `COOKIE_SECURE`, `MAX_TOKENS_PER_DAY`,
`RAG_STRATEGY`, `ENABLE_REAL_PROVIDERS`/`ENABLE_OLLAMA` (desabilitados por
padrão), `ALLOWED_MODELS` (allowlist de modelos reais) e
`FALLBACK_PROVIDERS`. Sem tokens, só loopback single-user; modo
compartilhado/multiusuário sem OIDC é recusado na configuração.

## Scripts

| Script                            | Função                                      |
| --------------------------------- | ------------------------------------------- |
| `npm start`                       | sobe o servidor                             |
| `npm test`                        | testes automatizados (fake, sem rede de IA) |
| `npm run lint`                    | ESLint                                      |
| `npm run format` / `format:check` | Prettier                                    |
| `npm run validate:traceability`   | valida a matriz M1–M122                     |

## Estrutura

```text
src/config.js            configuração validada
src/app.js               rotas HTTP, headers, validação, limites
src/services/            contexto, catálogo/ACL, RAG BM25, agentes, conversas, gateway
src/providers/           fake, Gemini, OpenAI/Anthropic/Ollama (desabilitados), catálogo
agents/                  templates declarativos de agente (exemplo)
public/                  index.html, styles.css, app.js (sem CDN)
context/                 agente.txt + base de conhecimento TXT
tests/                   node:test, sem credenciais
docs/engineering/        auditoria, roadmap, rastreabilidade e estado
```

## Limitações atuais

Catálogo de conhecimento com ACL/hash/versões/citações (txt/md/csv; PDF/DOCX
condicionais), RAG local BM25 (benchmark sintético em
`docs/engineering/evidence/rag-benchmark.json`; embedding/híbrida/reranking
opt-in sem benefício medido), agentes declarativos versionados, múltiplas
conversas com streaming simulado rotulado (sem stream nativo de provedor),
feedback/exportação, citações rotuladas como fontes consultadas e adaptadores
OpenAI/Anthropic/Ollama **desabilitados por padrão**. Sem persistência em
disco (sessão efêmera), sem contas multiusuário/OIDC, sem deploy. Estado por
requisito em `docs/engineering/traceability.json` e relatório em
`docs/engineering/FINAL_ENGINEERING_REPORT.md`; não publicado em produção.

## Licença

MIT — ver [`LICENSE`](LICENSE).
