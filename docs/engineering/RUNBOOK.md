# Runbook operacional (local, sem deploy autorizado)

## Subir e verificar

```bash
npm ci --ignore-scripts
npm start            # fake por padrão, http://127.0.0.1:3000
curl localhost:3000/health   # liveness, sem chamar LLM
curl localhost:3000/ready    # config + contexto carregáveis
```

Docker (não testado neste ambiente, sem Docker disponível):
`docker build -t chat-gemini .` e
`docker run -e APP_ACCESS_TOKEN=<token> -p 3000:3000 chat-gemini`
(host 0.0.0.0 no container exige token por configuração).

## Incidentes

| Cenário                 | Ação imediata                                                                                                          |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Chave exposta           | Desligar provedor real (`LLM_PROVIDER=fake`), revogar a chave no provedor, revisar histórico/cota, gerar nova restrita |
| Vazamento entre sessões | Desativar `/api/chat` (parar processo), preservar logs redigidos, rodar testes de isolamento antes de reabrir          |
| Cota/orçamento          | Conferir `GET /api/metrics` (ledger), manter `MAX_TOKENS_PER_DAY` fail-closed                                          |
| Provedor fora do ar     | Erros 502/503/504 são mapeados; não há fallback automático para outro provedor                                         |
| Versão com defeito      | Voltar ao commit anterior na branch (sem force push), rodar `npm test`                                                 |

## Rollback

Releases são identificadas por SHA. Rollback = checkout do SHA anterior +
`npm ci --ignore-scripts` + smoke `/health` e `/ready`. Sem migrações de banco
nesta etapa (sessões em memória), portanto sem perda de dados persistidos.
Backup/restore de dados persistentes: pendente junto com M73/M112.
