# Registro canônico de requisitos e matriz de rastreabilidade

M1–M122 preservam identificadores e intenção do guia. P0 bloqueia publicação, P1 operacional, P2 evolução, P3 expansão opcional. **Todos PENDENTES**; critérios são planos, não resultados. M11 compartilhado por H4/H11; primário H4. H6 cobre CI original e M35/M36/M117/M118. H2 corresponde à issue #1. Cada requisito fecha com evidência do commit e gate, não com esta PR.

| ID | História | Prioridade | Requisito | Critério de aceite verificável |
|---|---|---|---|---|
| M1 | H1 | P0 | Renderização segura | Usuário via textContent; Markdown da IA sanitizado por allowlist, links seguros e imagens externas bloqueadas; Playwright verifica payloads HTML/URL inertes e formatação. |
| M2 | H2 | P0 | Segredos fora do Git | git check-ignore confirma .env, logs e node_modules; revisão dos dois commits e scanner sem divulgar valores; rotação se exposição confirmada. |
| M3 | H3 | P0 | Sessões isoladas | Dois cookie jars com marcadores distintos não compartilham histórico; reset A preserva B, inclusive durante geração em curso; TTL e limite de sessões. |
| M4 | H4 | P0 | Limites e acesso | Sem credencial 401; corpo inválido 400/413; excedente por identidade/IP 429 sem chamar provedor; limite global e concorrência testados. |
| M5 | H1 | P0 | Dependência frontend local | Marked e sanitizador fixados no lock; browser offline não busca CDN; CSP sem script inline ou origem externa. |
| M6 | H7 | P1 | Limpar agente.txt | Snapshot demonstra ausência dos resíduos de ferramenta, mantendo comportamento aprovado; fixture UTF-8. |
| M7 | H5 | P0 | Instalação reprodutível | Manifesto e lock alinhados em nome, licença e versões; engines LTS; npm ci limpo e audit com decisão para alertas; SBOM. |
| M8 | H5 | P0 | Modelo estável | Config exige ID explícito homologado ou default GA aprovado; preview exige opt-in; modelo indisponível falha sem troca silenciosa. |
| M9 | H7 | P0 | Contexto limitado e cache | Limites de bytes por arquivo/total e tokens; atualização atômica invalida cache; documento excedente rejeitado ou corte explícito registrado; arquivo ilegível gera erro seguro. |
| M10 | H5 | P1 | Caminhos independentes do cwd | Iniciar pelo caminho absoluto a partir de diretório temporário serve assets e lê contexto correto; configuração absoluta validada. |
| M11 | H4 | P0 | Erros e prazo | Mock 429/503/timeout mapeados a códigos públicos distintos; deadline total incluindo retry; logs sem prompt/chave; resposta sem stack. |
| M12 | H7 | P0 | Instruções separadas dos dados | Captura mock prova system instruction distinta e fontes rotuladas como dados; teste adversarial mede, não promete imunidade; nenhuma autorização baseada na LLM. |
| M13 | H9 | P0 | Copy verificável | Remover promessas de criptografia ponta a ponta, SLA, analytics, integração e customização não entregues; revisão de todos os cards. |
| M14 | H8 | P1 | README executável | Revisor em checkout limpo segue requisitos, instalação, configuração, mock, contexto, limitações e licença sem ajuda. |
| M15 | H2 | P0 | Exemplo de ambiente | Arquivo contém placeholders sem segredos e todas variáveis obrigatórias validadas; scanner e teste de carregamento. |
| M16 | H9 | P1 | Botão em português | E2E sucesso, erro e timeout retornam botão para Enviar e foco correto. |
| M17 | H8 | P1 | Base demonstrativa | Fixture sintética com formato, unidades e fonte explícitos; perguntas esperadas verificadas pelo mock. |
| M18 | H9 | P1 | Idioma | DOM declara pt-BR e mensagens de erro e botões consistentes. |
| M19 | H9 | P1 | Acessibilidade | Rótulo associado, região live, ordem de foco e teclado, links válidos; axe e revisão manual WCAG 2.2 AA. |
| M20 | H10 | P1 | Separar frontend | HTML/CSS/JS independentes sem inline; E2E de regressão e CSP verde. |
| M21 | H5 | P0 | Scripts padrão | start, test, lint, format:check e format documentados; CI executa sem segredo. |
| M22 | H9 | P1 | Textos centralizados | Catálogo de strings PT-BR sem duplicações conflitantes; testes de erros previsíveis. |
| M23 | H12 | P0 | Threat model | DFD, fronteiras, ativos, STRIDE e riscos GenAI aprovados; cada risco tem dono, mitigação e teste. |
| M24 | H1 | P0 | CSP | Header enforce limita script/style/origens; relatório e E2E verificam ausência de execução e recursos terceiros não autorizados. |
| M25 | H12 | P0 | Cabeçalhos seguros | Teste HTTP confirma nosniff, frame-ancestors, referrer-policy e cache-control apropriados; HSTS somente HTTPS. |
| M26 | H12 | P0 | CORS restritivo | Same-origin por padrão; origem não autorizada não recebe ACAO; credenciais nunca com wildcard. |
| M27 | H3 | P0 | CSRF | POST autenticado sem token/origem válida recebe 403, incluindo reset e futuras rotas mutáveis. |
| M28 | H3 | P0 | Cookies seguros | Set-Cookie HttpOnly, SameSite e Secure em produção, Path restrito e TTL; sem ID em URL/log. |
| M29 | H3 | P0 | Fixação de sessão | ID rotaciona no login e privilégio; cookie antigo invalidado; sessão aleatória criptográfica. |
| M30 | H3 | P0 | Identidade e autorização | Matriz visitante/usuário/admin; acesso direto a IDs alheios negado sem vazar existência; modo local explícito bound loopback. |
| M31 | H4 | P0 | Schemas HTTP | Casos JSON nulo, array, tipo errado, campos extras, espaços e Unicode inválido tratados; respostas com schema e códigos estáveis. |
| M32 | H4 | P0 | Concorrência por identidade | N chamadas paralelas excedem limite configurado; fila limitada, cancelamento e liberação de slots. |
| M33 | H4 | P0 | Limite global | Teste de saturação com mock mostra teto global e 429/503 previsível sem crescimento ilimitado. |
| M34 | H12 | P0 | TLS | Homologação HTTPS e redirect seguro; proxy confiável explicitamente configurado; não declarar E2EE. |
| M35 | H6 | P0 | SCA | Audit/OSV do lock e revisão de alcançabilidade; achados altos/críticos sem tratamento bloqueiam release. |
| M36 | H6 | P1 | DAST | ZAP baseline em staging próprio com mock; relatório triado e sem vulnerabilidades altas/críticas abertas. |
| M37 | H7 | P0 | Confinamento de arquivos | Fixtures symlink, diretório .txt e caminho fora da raiz rejeitados; allowlist realpath, arquivos regulares, limites e permissões. |
| M38 | H13 | P0 | Injeção direta | Corpus adversarial sintético executado em modo autorizado; métricas e falhas registradas; sem vazamento ou ação proibida. |
| M39 | H13 | P0 | Injeção indireta | Documento sintético contendo instrução adversarial não obtém acesso extra; teste de políticas e avaliação probabilística. |
| M40 | H13 | P0 | Não divulgar dados | Canários em sessão/documento não autorizado nunca entram no payload enviado ao fake; zero ocorrências críticas em suíte autorizada. |
| M41 | H1 | P0 | Saída não confiável | Schema, limite, sanitização e URLs validados; nenhuma execução de código, ferramenta ou chamada baseada em texto do modelo. |
| M42 | H7 | P0 | Separação semântica | Captura dos requests verifica metadados e fronteiras de dados; instruções do sistema sem credenciais; delimitação não usada como ACL. |
| M43 | H3 | P0 | ACL pré-inferência | Usuário sem permissão recebe negação antes de retrieval/LLM; testes por agente, documento e sessão. |
| M44 | H13 | P1 | Dados sensíveis na entrada | Fixtures sintéticas de PII/segredo bloqueadas ou minimizadas conforme política; medir falsos positivos e negativos. |
| M45 | H13 | P1 | Dados sensíveis na saída | Canários e padrões sensíveis removidos/bloqueados conforme política; sem logs integrais; revisão de falsos negativos. |
| M46 | H14 | P1 | Proveniência e poisoning | Somente admin autorizado ingere versão validada; hash, aprovação e rollback; documento adulterado rejeitado. |
| M47 | H13 | P1 | Políticas versionadas | Cada execução registra ID/versão de política sem conteúdo sensível; mudança exige revisão e rollback. |
| M48 | H13 | P0 | Suíte adversarial | Dataset versionado com casos diretos/indiretos e isolamento; mock obrigatório, avaliação real só com orçamento autorizado; relatório por categoria. |
| M49 | H13 | P1 | Red teaming | Revisão periódica em ambiente próprio sintético; achados com severidade, dono, prazo e reteste. |
| M50 | H19 | P3 | Autoridade de ferramentas | Ferramentas desabilitadas por padrão; se adotadas, escopo mínimo, validação determinística e confirmação de efeitos externos; teste de negação. |
| M51 | H7 | P1 | Prompt builder | Função pura monta instrução, fontes, história e limites; testes de snapshot sem chaves. |
| M52 | H16 | P2 | Templates | Schema de template validado; variáveis desconhecidas ou faltantes rejeitadas; render determinístico. |
| M53 | H16 | P1 | Versionamento de prompts | Cada run tem hash/version ID; versão publicada imutável; teste de resolução. |
| M54 | H16 | P1 | Rollback de prompts | Ativação anterior atômica; auditoria de ator/data e teste de reversão. |
| M55 | H16 | P2 | Config por agente | Config validada por capacidade do modelo e política global; valores fora da faixa negados. |
| M56 | H15 | P1 | Regressão de prompts | Comparar candidato com baseline em dataset congelado; regressão além da margem bloqueia promoção. |
| M57 | H16 | P2 | Saídas estruturadas | Schema validado localmente mesmo com suporte do provedor; saída inválida recebe erro seguro sem execução. |
| M58 | H15 | P2 | Experimentos A/B | Experimento com consentimento se real, alocação determinística, métrica e amostra pré-definidas; rollback. |
| M59 | H14 | P1 | Catálogo | Documento recebe ID, título, estado e ACL; CRUD auditado e listagem autorizada. |
| M60 | H14 | P1 | Metadados | Fonte, hash, versão, origem, data, classificação, proprietário e licença obrigatórios. |
| M61 | H14 | P1 | Hash e deduplicação | Reingestão dos mesmos bytes não duplica versão; colisão de nome não confunde ID. |
| M62 | H14 | P1 | Versões de documentos | Versão ativa consistente por requisição; auditoria de mudanças e restauração; exclusão respeita retenção. |
| M63 | H17 | P2 | Formatos adicionais | PDF/DOCX/MD/CSV só após validação MIME, conteúdo, tamanho e parser isolado; arquivos perigosos rejeitados. |
| M64 | H17 | P2 | Ingestão | Jobs idempotentes com estados pending/ready/error, limites e reprocessamento seguro; nenhum documento incompleto recuperável. |
| M65 | H17 | P2 | Chunking | Offsets, fonte, hash e tamanho em tokens reproduzíveis; testes para textos vazios, Unicode e tabelas. |
| M66 | H17 | P2 | Embeddings | Modelo e dimensão versionados; índice rejeita mistura; custo/privacidade aprovados; mock no CI. |
| M67 | H17 | P2 | Busca textual | Baseline FTS5/BM25 com top-k, filtro ACL e corpus; medir recall@k versus contexto integral. |
| M68 | H17 | P2 | Busca semântica | Ranking por embedding com filtros antes de retornar trechos; benchmark de relevância e latência. |
| M69 | H17 | P2 | Busca híbrida | Fusão lexical/semântica determinística; avaliação mostra benefício frente às baselines sem custo excessivo. |
| M70 | H17 | P2 | Reranking | Top-k limitado, deadline e alternativa sem reranker; ablação demonstra ganho. |
| M71 | H14 | P1 | Citações | Cada referência resolve ID/versão/trecho autorizado; citações inexistentes rejeitadas; UI permite conferir origem. |
| M72 | H17 | P2 | Exclusão e reindexação | Excluir documento remove recuperação, cache e índice; reindexação atômica e teste de busca depois de apagar. |
| M73 | H3 | P1 | Persistência | Restart mantém somente sessões persistentes autorizadas; migrations e rollback/backup testados; modo efêmero explícito. |
| M74 | H18 | P2 | Múltiplas conversas | CRUD por dono e agente; trocar conversa não mistura histórico; ID alheio retorna negação. |
| M75 | H4 | P0 | Memória por tokens | Janela respeita limite total incluindo system/context/output/thinking; truncagem preserva pares e informa quando relevante. |
| M76 | H18 | P2 | Resumo de memória | Resumo marcado como dado não confiável, versionado e limitado; eval de perda de fatos e exclusão propagada. |
| M77 | H3 | P0 | Retenção | TTL e política por classe documentados; job/teste de expiração elimina dados e cache; exceções de backup declaradas. |
| M78 | H18 | P1 | Exportar/apagar dados | Exportação autenticada só do dono; exclusão verifica banco, índice e cache, backup segue prazo documentado. |
| M79 | H3 | P0 | Ordenação e reset | Duas gerações concorrentes não corrompem ordem; reset com epoch invalida resposta antiga; teste de corrida determinístico. |
| M80 | H20 | P1 | Contrato LLM | Interface normaliza request, result, usage, status e cancelamento; teste de contrato sem rede. |
| M81 | H20 | P1 | Adaptador Gemini | SDK encapsulado; mocks verificam model, config, finish reason, usage e erro; sem segredo nos logs. |
| M82 | H19 | P3 | OpenAI e Anthropic | Adaptadores opcionais após ADR e aprovação de dados/custos; mesmo contrato e testes sem rede. |
| M83 | H19 | P3 | Ollama | Adaptador local opt-in, endpoint allowlist e timeout; teste runtime simulado; benchmark hardware separado. |
| M84 | H20 | P2 | Catálogo de modelos | Registro de ID, capacidades, limites, status e data de revisão; inválidos/descontinuados bloqueados. |
| M85 | H20 | P1 | Retry bounded | Mock 429/5xx transitório respeita Retry-After, jitter, máximo tentativas e orçamento; 4xx não retenta. |
| M86 | H20 | P1 | Circuit breaker | Falhas repetidas abrem circuito; half-open limitado; métricas e teste com relógio falso. |
| M87 | H19 | P3 | Fallback controlado | Somente provedores/modelos previamente autorizados para mesma classificação; nenhum fallback se política/orçamento negar. |
| M88 | H18 | P2 | Streaming | SSE com cancelamento, backpressure, autenticação e render seguro; erro parcial sinalizado; sem executar HTML incremental inseguro. |
| M89 | H20 | P0 | Cancelamento | Disconnect/abort libera slot e impede escrita tardia; consumo estimado permanece reservado até reconciliação; não promete cancelar cobrança. |
| M90 | H4 | P0 | Tokens entrada | Registrar metadados reais do provedor e estimativa prévia; mock com system/history/context; ausência de usage marcada desconhecida. |
| M91 | H4 | P0 | Tokens saída | Registrar output e reasoning quando faturável; teste reconcilia usage sem confundir tokens visíveis e totais. |
| M92 | H4 | P0 | Teto tokens | Input+output+thinking e margem dentro do modelo/orçamento; rejeição antes de inferência; nenhuma chamada no caso excedente. |
| M93 | H4 | P0 | Orçamento diário/mensal | Reserva atômica pré-chamada e reconciliação; concorrência nunca ultrapassa teto de reservas; falha desconhecida mantém reserva conservadora. |
| M94 | H4 | P1 | Cota por usuário | Teste identidade independente do IP, reinício e janela; erro 429 e Retry-After coerentes. |
| M95 | H4 | P1 | Estimativa prévia | Tabela tarifária versionada por modelo/tier/moeda e data; preço desconhecido bloqueia uso pago; cálculo unitário verificável. |
| M96 | H17 | P2 | Cache do provedor | Opt-in por modelo e classificação de dados; medir cache hit, retenção e custo, inclusive armazenamento/escrita; desligamento testado. |
| M97 | H18 | P2 | Painel de consumo | Totais por período/modelo/usuário autorizado batem com ledger; mostra estimado versus real sem segredos. |
| M98 | H15 | P0 | Dataset de Evals | 300 casos planejados com IDs, gabarito/rubrica, classificação e split; suíte mínima P0 cobre segurança, abstention e fatos; sem dados reais. |
| M99 | H15 | P1 | Groundedness | Afirmações atômicas apoiadas/total em amostra rotulada; alvo 95% provisório e denominador explícito. |
| M100 | H15 | P1 | Relevância | Rubrica 0/1/2 com dupla revisão amostral; meta inicial 90% casos aceitáveis. |
| M101 | H15 | P1 | Alucinação | Taxa de afirmações sem suporte entre afirmações verificáveis; meta <=5%; separar desconhecido de incorreto. |
| M102 | H15 | P0 | Abstenção | Casos sem evidência não inventam; meta proposta >=95%, e zero falsa autorização em casos críticos. |
| M103 | H17 | P2 | Métricas retrieval | Recall@k, precision@k e latência sobre conjunto de relevância rotulado; comparar estratégias. |
| M104 | H15 | P1 | Regressão de modelos | Mesmo dataset e orçamento de saída por modelo, repetição e intervalos; aprovação antes de troca. |
| M105 | H18 | P2 | Feedback | Voto autenticado, opt-in de comentário, redaction e exclusão; vinculado ao run sem prompt em log. |
| M106 | H15 | P1 | Revisão humana | Amostra estratificada, rubrica versionada e desacordos adjudicados; relatório com cobertura. |
| M107 | H11 | P0 | Métricas operacionais | Contadores e histogramas por rota/status/modelo sem cardinalidade de usuário; teste com mock e SLO definido. |
| M108 | H11 | P2 | Tracing OTel | Trace request->retrieval->LLM com IDs e duração; nenhum texto/chave no exporter; amostragem controlada. |
| M109 | H11 | P1 | Alertas | Simular quota, erro e indisponibilidade; alerta chega ao responsável sem PII, com runbook. |
| M110 | H11 | P0 | Health/readiness | Health local sem chamada LLM; readiness 503 quando configuração/storage inválidos; nenhum detalhe sensível. |
| M111 | H11 | P0 | Shutdown gracioso | SIGTERM para novas requisições, drena com deadline e fecha storage; teste de processo e reserva pendente. |
| M112 | H11 | P1 | Backup e restore | Restore em ambiente isolado prova integridade e RPO/RTO; encryption e retenção documentadas. |
| M113 | H11 | P0 | Incidentes | Runbook para segredo exposto, vazamento, quota e indisponibilidade; simulação de mesa com responsáveis. |
| M114 | H13 | P0 | Privacidade | Inventário, finalidade, categorias, contato, retenção, direitos e aviso de provedor revisados; política aprovada antes de dados reais. |
| M115 | H13 | P0 | Termos do provedor | Registrar tier, país, restrição etária, tratamento/transferência e data dos termos; bloquear dados pessoais/confidenciais em unpaid e usuários menores. |
| M116 | H3 | P1 | Purge automático | Relógio falso prova expiração em banco/índice/cache; job repetível e auditável. |
| M117 | H6 | P1 | SBOM | CycloneDX/SPDX por commit e imagem, inclui dependências transitivas e frontend; artefato revisável. |
| M118 | H6 | P1 | SAST | CodeQL em PR, permissões mínimas e análise triada; achado alto/crítico bloqueado. |
| M119 | H2 | P0 | Secret scanning | Confirmar no GitHub secret scanning/push protection; scanner local/CI com fixture sintética, sem registrar valores. |
| M120 | H11 | P1 | Container scan | Imagem fixada por digest, usuário não root, scan com relatório; altos/críticos tratados ou exceção aprovada. |
| M121 | H11 | P0 | Ambientes separados | Staging com fake e dados sintéticos, credenciais e storage isolados; promoção explícita; CI de fork sem segredos. |
| M122 | H11 | P0 | Rollback | Reverter versão e configuração sem perda indevida, testar compatibilidade de migração e recuperação; release identificável por SHA. |

Riscos/achados: [AUDIT.md](AUDIT.md) e [THREAT-MODEL.md](THREAT-MODEL.md). História → épico → wave/gate: [ROADMAP.md](ROADMAP.md). A ID M também é a ID de caso de aceitação: AC-Mn; implementação registra ambiente, hash, comando, resultado, evidência, executor e revisão. P0 inaplicável exige demonstração, aprovação e ADR, jamais dispensa de controle aplicável.
