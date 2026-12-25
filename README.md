# chat-gemini

Chat de IA educacional e local, construído em JavaScript (Node.js + Express), que consulta uma base de conhecimento fornecida pelo operador. A interface web permite experimentar conversas, recuperação de contexto (RAG) e agentes declarativos, sem exigir conta ou chave de API no modo de demonstração.

**Estado: desenvolvimento e homologação local. Não está aprovado para produção, hospedagem pública, uso multiusuário ou tratamento de dados sensíveis.** O modo padrão usa um provedor simulado, não um modelo de IA real.

## Executar localmente (sem custo de IA)

Requisitos: Node.js 24 (versão do CI e runtime fixado para hospedagem), npm e Git. A instalação de dependências exige acesso ao registro npm; o provedor fake não consulta APIs de IA.

```bash
git clone https://github.com/engffsantos/chat-gemini.git
cd chat-gemini
npm ci --ignore-scripts
cp .env.example .env
LLM_PROVIDER=fake HOST=127.0.0.1 ENABLE_REAL_PROVIDERS=false ENABLE_OLLAMA=false MAX_TOKENS_PER_DAY=0 FALLBACK_PROVIDERS= npm start
```

Abra <http://127.0.0.1:3000> (porta padrão). Teste a pergunta **Qual o preço do Item A?** A resposta é simulada de forma determinística e baseada no contexto local. A presença de uma chave Gemini no ambiente não ativa o provedor real.

## Base de conhecimento

A pasta `context/` contém exemplos fictícios em UTF-8:

- `agente.txt`: instrução de comportamento do assistente.
- `base.txt` e outros arquivos TXT: material de referência para respostas.

Use fatos claros e fontes verificáveis. Para ensaios privados, defina `CONTEXT_DIR` para uma pasta local fora do repositório. Nunca versione material privado, tokens, chaves ou dados pessoais. Os arquivos de contexto demonstrativos são versionados.

A curadoria aceita TXT, Markdown e CSV, com metadados, hash, versões, controle de acesso e citações. PDF e DOCX ainda são rejeitados até adoção de parser isolado e validado. O RAG padrão é BM25; as demais estratégias são experimentais e não têm vantagem comprovada sobre a base real.

## Configuração e limites

Consulte [`.env.example`](.env.example). Parâmetros principais:

| Variável                                 | Finalidade                                                                       |
| ---------------------------------------- | -------------------------------------------------------------------------------- |
| `LLM_PROVIDER`                           | `fake` por padrão; adaptadores para `gemini`, `openai`, `anthropic` e `ollama`   |
| `HOST`, `PORT`                           | Endereço e porta do servidor                                                     |
| `CONTEXT_DIR`                            | Pasta alternativa de contexto local                                              |
| `APP_ACCESS_TOKEN`, `APP_ADMIN_TOKEN`    | Tokens distintos, com pelo menos 32 caracteres; acesso não concede administração |
| `COOKIE_SECURE`                          | Cookies seguros em ambiente HTTPS                                                |
| `RAG_STRATEGY`, `RAG_TOP_K`              | Estratégia de recuperação e quantidade de resultados                             |
| `ENABLE_REAL_PROVIDERS`, `ENABLE_OLLAMA` | Ativação explícita de provedores, desabilitada por padrão                        |
| `ALLOWED_MODELS`, `MAX_TOKENS_PER_DAY`   | Allowlist explícita e orçamento diário de tokens; zero bloqueia inferência real  |
| `FALLBACK_PROVIDERS`                     | Fallback governado; vazio por padrão                                             |

Sem tokens, o serviço somente aceita execução single-user em loopback. A configuração rejeita identidade multiusuário sem OIDC. Fora de loopback exige tokens de acesso/admin distintos e HTTPS ou exceção HTTP explicitamente configurada. Esta alternativa técnica não constitui autorização para expor a aplicação; permaneça em loopback.

### Provedores reais (opcionais, não homologados)

Não habilitados por padrão. Para um futuro ensaio Gemini especificamente autorizado, são necessários `LLM_PROVIDER=gemini`, `ENABLE_REAL_PROVIDERS=true`, `GEMINI_API_KEY`, `GEMINI_MODEL` (modelo GA explicitamente escolhido), allowlist de modelos e orçamento positivo. Outros adaptadores têm configuração e restrições próprias.

O orçamento local de tokens não garante ausência de cobrança, e o conteúdo enviado pode ser processado por terceiros. Consulte [provedores](docs/engineering/PROVIDERS.md) e [modelo de ameaças](docs/engineering/THREAT-MODEL.md). Não execute testes com chaves reais ou dados sensíveis sem autorização e avaliação de custos, privacidade e finalidade.

## Verificação e testes

```bash
npm run lint
npm test
node --test --experimental-test-coverage tests/*.test.js
npm run validate:traceability
node evals/run-evals.mjs
npm run test:e2e:dom
npm run test:a11y
npx --no-install playwright install chromium
npm run test:e2e
npm run security:secret
npm run security:sast
npm run security:runtime
npm run security:dast
npm run security:load
npm run sbom
npm audit
```

A instalação do Chromium exige download e pode exigir dependências de sistema. Testes de DOM e acessibilidade em jsdom complementam o navegador real; não o substituem. `npm run format:check` verifica a formatação; `npm run format` altera arquivos.

- [CI](.github/workflows/ci.yml): instalação pelo lockfile, lint, testes, cobertura, rastreabilidade M1–M122, 300 evals determinísticos e auditoria npm.
- [Validação D10](.github/workflows/external-validation.yml): Chromium/Playwright e axe, segurança/carga fake, build e scan Trivy da imagem local, baseline passivo OWASP ZAP em loopback.
- [GitHub Actions](https://github.com/engffsantos/chat-gemini/actions): resultados por commit.

Os evals fake validam o harness, não a qualidade, relevância ou segurança de um modelo real. Testes automatizados de acessibilidade não certificam conformidade WCAG. Auditoria npm limpa não garante ausência de vulnerabilidades na imagem Docker. O build local não publica imagens nem comprova prontidão operacional.

## Estrutura

```text
server.js             entrada do servidor HTTP
src/config.js         configuração e validações
src/app.js            rotas, headers, limites e autenticação local
src/services/         contexto, catálogo, RAG, agentes, sessões e gateway
src/providers/        adaptadores fake e provedores opcionais
public/               interface HTML/CSS/JS sem CDN
context/              exemplos sintéticos em TXT
agents/               templates declarativos de agentes
tests/                testes Node.js
tests-dom/            testes em DOM simulado
e2e/                  testes em navegador real
evals/                dataset e runner de avaliações
scripts/              validação, segurança e SBOM
docs/engineering/     arquitetura, decisões, requisitos e evidências
```

## Limitações e publicação

Para uma demonstração privada autorizada na Vercel, mantenha Vercel Authentication em **All Deployments** e provisionamento manual. O handler hospedado exige `APP_ACCESS_TOKEN` e `APP_ADMIN_TOKEN` distintos, cookies seguros e hosts conhecidos através das variáveis oficiais da Vercel ou `ALLOWED_HOSTS`. Ele força o provedor fake, sem fallback real nem orçamento de tokens. Os tokens devem ser cadastrados como segredos no painel, não no GitHub. O estado em memória é efêmero e pode variar entre instâncias serverless; não é uma aplicação multiusuário ou pronta para produção comercial.


- Estado de sessão, catálogo, versões e controles de consumo em memória; reiniciar o servidor pode perder esse estado. Não há persistência em banco homologada.
- Single-user local, sem OIDC, sem isolamento multiempresa comprovado; tokens não representam usuários individuais.
- Streaming simulado e rotulado, sem stream nativo de provedor; ferramentas externas negadas por padrão.
- Nenhuma avaliação de modelo real está homologada; faltam decisões de retenção, TLS/hospedagem, avaliação humana/leitor de tela e demais verificações operacionais.
- A existência de Dockerfile ou workflow não autoriza deploy. Integrar código na `main` é diferente de disponibilizar publicamente o aplicativo.

Consulte a [rastreabilidade dos 122 requisitos](docs/engineering/traceability.json), o [relatório de engenharia](docs/engineering/FINAL_ENGINEERING_REPORT.md) e as [decisões D1–D10](docs/engineering/DECISIONS-D1-D10.md). Esses documentos registram etapas anteriores; compare suas datas e commits com os checks recentes.

## Licença

MIT — ver [LICENSE](LICENSE).
