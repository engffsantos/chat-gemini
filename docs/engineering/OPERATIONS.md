# Operação, custos, segurança de release

## NFRs e critérios iniciais (propostas)

Modo piloto privado de uma instância. Carga inicial 4 inferences simultâneas; medir p95 overhead local <=200ms excluindo LLM em fake, sem crescimento ilimitado de memória; timeout total 30s; disponibilidade alvo a definir depois de baseline (não afirmar 99,9%); RPO 24h/RTO 2h candidatos se SQLite persistente. 320px e desktop, teclado e leitor de tela; WCAG 2.2 AA alvo, não certificação. Métricas: request/error/status, p50/p95, queue/slots, token estimate/actual, budget rejections, cache hit, readiness, Evals. Nenhum conteúdo de prompt ou user-ID em labels/logs. Traces opt-in sem dados pessoais.

## Controle financeiro

Tabela de preço versionada por modelo, moeda, tier, vigência; sem valores fictícios. Entrada = sistema + histórico + contexto + mensagem + overhead; output inclui reasoning faturável. Estimativa conservadora = soma dos tokens por classe * tarifa / 1e6 + operações/cache/armazenamento aplicáveis. Reserva transacional antes de call, cada retry consome reserva. Custo efetivo reconciliado com usageMetadata do SDK, contrato atual a validar; desconhecido não é zero. Limites do provedor por projeto (RPM/TPM/RPD e outros), não por API key; limites reais no AI Studio não consultados. Cotas são variáveis, não garantia financeira. Definir budget diário/mensal e margem aprovados; modelo pago default bloqueado; fake sem custo. Fallback entre modelos/provedores exige mesma autorização de dados e teto.

## Deploy futuro

Docker com imagem Node suportada fixada por digest no release, build reproduzível, npm ci, non-root, read-only FS exceto volume definido, .dockerignore excluindo secrets/contexto restrito, health/readiness sem chamada externa. Expor somente via TLS reverse proxy confiável, egress allowlist, staging credenciais e volume isolados. Não embutir chave em build args ou Docker layer. Testar Docker local com fake, sem deploy. Documentar versionamento SemVer, CHANGELOG, imagem SHA, migration, rollback e restauração. Backups criptografados com teste restore em ambiente temporário; expiração e purge verificáveis.

## Runbook

| Incidente               | Gatilho                 | Ação inicial                                                             | Evidência de resolução                                                  |
| ----------------------- | ----------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Exposição de chave      | detector ou uso anômalo | desligar chamadas, revogar chave pelo provedor, revisar histórico e cota | nova credencial restrita, scanner limpo, incidente registrado sem valor |
| Vazamento cross-session | canário/relato          | desativar endpoint, preservar log redigido, identificar dados afetados   | regressão isolamento aprovada e avaliação de notificação                |
| Cota/overspend          | ledger/429              | bloquear inferência, reconciliar reservas, verificar painel oficial      | divergência explicada e orçamento aprovado                              |
| Upstream 5xx/timeout    | alerta                  | circuit breaker, resposta segura, sem fallback não aprovado              | mock recovery e serviço observado                                       |
| Falha de versão         | smoke/readiness         | rollback imagem/config e migração compatível; restore se preciso         | smoke, integridade e release SHA                                        |
| Corrupção DB            | integridade/backup      | isolar storage, restaurar último backup verificado                       | teste de consistência e RPO/RTO                                         |

Gates: todos P0 aplicáveis PASS, evidência no SHA candidato, aprovações explícitas de segurança, dados, orçamento, operação e dono; nenhuma publicação automática. Testes/mock e documentos não demonstram disponibilidade do modelo real ou SLA.
