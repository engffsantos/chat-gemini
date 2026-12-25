# Provedores de IA — custo, privacidade e governança (W11)

Estado: **fake é o padrão** (mesmo com chave presente no ambiente); Gemini é opt-in explícito como os demais reais (R1);
OpenAI/Anthropic/Ollama foram implementados atrás do gateway, mas ficam
**desabilitados por padrão** (fail-closed). Nenhuma chamada real foi feita
nesta missão; contratos foram testados com HTTP mock local e fake.

| Provedor  | Habilitação                                                                                                                              | Custo                                                          | Privacidade                                                           |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------- |
| fake      | padrão                                                                                                                                   | zero                                                           | local, sem rede                                                       |
| gemini    | `LLM_PROVIDER=gemini` + `ENABLE_REAL_PROVIDERS=true` + chave + modelo GA na allowlist + orçamento > 0 (chave sozinha não ativa nada, R1) | preço não registrado no catálogo (desconhecido = não inventar) | dados saem para o Google; validar tier/termos/idade antes de uso real |
| openai    | `ENABLE_REAL_PROVIDERS=true` + chave + modelo + orçamento > 0                                                                            | idem                                                           | dados saem para a OpenAI; exige aprovação D2/D4                       |
| anthropic | idem                                                                                                                                     | idem                                                           | dados saem para a Anthropic; exige aprovação D2/D4                    |
| ollama    | `ENABLE_OLLAMA=true` + modelo; endpoint loopback por padrão                                                                              | zero de API (hardware local)                                   | local se loopback; remoto exige opt-in                                |

Governança do gateway: orçamento diário de tokens com reserva prévia
(bloqueia provedor pago com orçamento zero), concorrência, timeout,
cancelamento, retry limitado só em erro transitório (respeita Retry-After
com teto), circuit breaker por provedor, fallback somente para provedores
pré-autorizados em `FALLBACK_PROVIDERS` (nunca em orçamento/cancelamento) e
ferramentas negadas por padrão (`TOOLS_DENIED`). Catálogo em
`src/providers/catalog.js`: modelo preview/descontinuado bloqueado, preço
desconhecido retorna custo `null` em vez de estimativa inventada.

Antes de habilitar qualquer provedor real: decidir D2 (modelo/orçamento),
D4 (dados/retenção/privacidade), registrar preço e termos vigentes no
catálogo e rodar Evals autorizados com teto.
