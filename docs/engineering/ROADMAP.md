# Roadmap, épicos, histórias, gates

Escopo: evoluir protótipo local para piloto privado; expansão SaaS/multiagentes é hipótese, não mandato. WIP máximo 2, PR pequena, testes de caracterização antes de refactor. As waves são fatias/dependências, não promessa de semanas. P0 pode ser antecipado: W1 contenção não espera H5 completo; fixar assets e testes mínimos em W1, finalizar H5/H6 em W2. Em W1 não expor serviço; limites mínimos de H4 antecipados. Partes P1/P2 de histórias podem virar follow-ups vinculados. Não publicar até G6.

| Épico                           | Objetivo                                   |
| ------------------------------- | ------------------------------------------ |
| E1 Segurança web/supply chain   | Reduzir exposição imediatamente            |
| E2 Identidade e inferência      | Isolamento, limites, contratos             |
| E3 Fundação de engenharia       | Reprodutibilidade, qualidade e colaboração |
| E4 Segurança e qualidade de IA  | Proveniência, avaliações, governança       |
| E5 Experiência e acessibilidade | Interface verificável                      |
| E6 Operação                     | Resiliência, custos, release               |
| E7 Expansão controlada          | RAG, agentes, provedores condicionais      |

## Histórias (originais H1–H11 preservadas, H12–H20 novas)

### H1 — Renderizar chat sem código (E1, W1)

Como visitante, quero ler respostas formatadas e seguras, para proteger meu navegador.
Dependências: H5.
Critérios: M1, M5, M24, M41. Ver AC individuais na matriz.

### H2 — Segredos fora do Git (E1, W1)

Como mantenedor, quero proteger a chave e configurações, para evitar abuso de cota.
Dependências: —. Issue existente [#1](https://github.com/engffsantos/chat-gemini/issues/1); reutilizar.
Critérios: M2, M15, M119. Ver AC individuais na matriz.

### H3 — Conversas privadas (E2, W3)

Como usuário, quero sessões isoladas com autorização, para preservar privacidade.
Dependências: H2,H6.
Critérios: M3, M27, M28, M29, M30, M43, M73, M77, M79, M116. Ver AC individuais na matriz.

### H4 — Uso controlado da API (E2, W4)

Como operador, quero limitar consumo e classificar erros, para evitar indisponibilidade e cobrança.
Dependências: H2,H5,H6,H3.
Critérios: M4, M11, M31, M32, M33, M75, M90, M91, M92, M93, M94, M95. Ver AC individuais na matriz.

### H5 — Instalação previsível (E3, W2)

Como desenvolvedor, quero instalar e executar com versões conhecidas, para reproduzir resultados.
Dependências: H2.
Critérios: M7, M8, M10, M21. Ver AC individuais na matriz.

### H6 — Testes, lint e CI (E3, W2)

Como mantenedor, quero validar PR automaticamente, para evitar regressão.
Dependências: H5.
Critérios: M35, M36, M117, M118, mais proteção main, CI npm ci/lint/test/audit, testes unitários e integração sem rede. Ver AC individuais na matriz.

### H7 — Contexto e personalidade confiáveis (E4, W5)

Como usuário, quero respostas fundamentadas, para reduzir respostas inventadas.
Dependências: H5,H6,H3.
Critérios: M6, M9, M12, M37, M42, M51. Ver AC individuais na matriz.

### H8 — Documentação para começar (E3, W2)

Como novo colaborador, quero seguir instruções reproduzíveis, para executar sem ajuda.
Dependências: H5.
Critérios: M14, M17. Ver AC individuais na matriz.

### H9 — Página acessível e honesta (E5, W1)

Como visitante, quero interface em português e claims verificáveis, para usar sem barreiras.
Dependências: H1.
Critérios: M13, M16, M18, M19, M22. Ver AC individuais na matriz.

### H10 — Módulos testáveis (E3, W2)

Como desenvolvedor, quero separar responsabilidades, para manter comportamento.
Dependências: H6.
Critérios: M20. Ver AC individuais na matriz.

### H11 — Operar e recuperar serviço (E6, W6)

Como operador, quero observar, implantar e reverter, para reduzir impacto de incidentes.
Dependências: H3,H4,H6,H13.
Critérios: M107, M108, M109, M110, M111, M112, M113, M120, M121, M122, M11 (compartilhado), Docker build/run sem chave embutida e JSON logs. Ver AC individuais na matriz.

### H12 — Fronteiras web protegidas (E1, W1)

Como mantenedor, quero controlar origem, transporte e cabeçalhos, para reduzir exposição.
Dependências: H2.
Critérios: M23, M25, M26, M34. Ver AC individuais na matriz.

### H13 — Segurança e governança de IA (E4, W5)

Como responsável por dados, quero limitar dados e autoridade do modelo, para evitar exposição e violações.
Dependências: H3,H4,H7.
Critérios: M38, M39, M40, M44, M45, M47, M48, M49, M114, M115. Ver AC individuais na matriz.

### H14 — Conhecimento rastreável (E4, W7)

Como gestor de conteúdo, quero versionar e citar fontes, para auditar respostas.
Dependências: H7,H13.
Critérios: M46, M59, M60, M61, M62, M71. Ver AC individuais na matriz.

### H15 — Evals reproduzíveis (E4, W5)

Como mantenedor, quero medir qualidade e regressão, para decidir com evidências.
Dependências: H6,H7.
Critérios: M56, M58, M98, M99, M100, M101, M102, M104, M106. Ver AC individuais na matriz.

### H16 — Agentes e prompts configuráveis (E7, W9)

Como administrador, quero publicar versões de agentes, para personalizar sem alterar app.
Dependências: H14,H15,H20.
Critérios: M52, M53, M54, M55, M57. Ver AC individuais na matriz.

### H17 — RAG incremental (E7, W8)

Como usuário, quero recuperar trechos relevantes, para melhorar precisão e custo.
Dependências: H14,H15.
Critérios: M63, M64, M65, M66, M67, M68, M69, M70, M72, M96, M103. Ver AC individuais na matriz.

### H18 — Experiência e memória avançada (E5, W10)

Como usuário, quero gerenciar conversas e feedback, para controlar dados e experiência.
Dependências: H3,H4,H20.
Critérios: M74, M76, M78, M88, M97, M105. Ver AC individuais na matriz.

### H19 — Expansão de provedores/ferramentas (E7, W11)

Como administrador, quero usar integrações autorizadas, para evitar dependência e agência excessiva.
Dependências: H13,H20.
Critérios: M50, M82, M83, M87. Ver AC individuais na matriz.

### H20 — Gateway de IA resiliente (E2, W4)

Como desenvolvedor, quero adaptar modelo com contrato claro, para conter falhas e consumo.
Dependências: H5,H6.
Critérios: M80, M81, M84, M85, M86, M89. Ver AC individuais na matriz.

## Waves e gates

| Wave | Entrega                                                                                         | Dependência/gate                                                                                                            |
| ---- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| W0   | Baseline reproduzível, auditoria, ADR, threat model, dataset inicial, teste caracterização mock | G0: baseline SHA e inventário; execução ainda pendente                                                                      |
| W1   | H1,H2,H9 P0,H12; bind loopback, limite mínimo H4; sem exposição                                 | G1: teste browser/XSS, secret scan, headers, sem acesso externo ao modo local                                               |
| W2   | H5,H6,H8,H10 incremental; CI e proteção main                                                    | G2: npm ci limpo, lint/test/scan, branches protegidas e PR obrigatório comprovados                                          |
| W3   | H3: autenticação, isolamento, reset, retenção                                                   | G3: 2 sessões, ACL, corrida, CSRF, cookie, exclusão; zero vazamento                                                         |
| W4   | H4,H20: reserva transacional, gateway, erros, limites                                           | G4a: load mock, concorrência, timeout/cancelamento e orçamento fail-closed                                                  |
| W5   | H7,H13,H15: prompt/ACL, política dados/termos, avaliações                                       | G4: Evals aprovados; avaliação real somente com nova autorização e teto; zero falha crítica                                 |
| W6   | H11: staging, Docker, observabilidade, rollback, incidentes                                     | G5: smoke/restore/rollback mock; G6: todos P0 aplicáveis com evidência, SCA tratada, revisão humana e autorização explícita |
| W7   | H14: catálogo, versões, citações                                                                | G7a: fontes resolvíveis e ACL                                                                                               |
| W8   | H17: FTS5 primeiro; embeddings/híbrida somente após benchmark                                   | G7b: ganho versus baseline, custo e latência aprovados                                                                      |
| W9   | H16: agentes declarativos versionados                                                           | G7c: configuração, isolamento, promoção e rollback                                                                          |
| W10  | H18: conversas e UX/feedback/streaming                                                          | G7d: E2E, cancelamento e privacidade                                                                                        |
| W11  | H19: provedores e ferramentas opcionais                                                         | G7: ADR específico, contrato e negação por padrão                                                                           |

G6 ainda NÃO aprovado. Antes de G6: aprovar deployment/data policy, SLO e limites; validar todos P0 mesmo se associados a wave posterior; M98/M102/M48 demandam teste real autorizado ou decisão explícita de não operar LLM real. G0 parcial: leitura estática concluída, reprodução ainda pendente. Não confundir PR de docs com entrega funcional.

## Definition of Done

- [ ] AC-Mn e teste novo quando altera comportamento; código e evidência no mesmo PR ou link imutável.
- [ ] Unit/integration/contract/e2e relevantes, sem segredos, com fake por padrão; lint/format/scan; cobertura módulos críticos >=90% branches proposta (não substituir testes de comportamento).
- [ ] Revisão independente, Conventional Commit, issue vinculada; não usar auto-merge; required check do SHA candidato.
- [ ] Avaliação de privacidade, custo, segurança de IA e acessibilidade conforme impacto; migração/rollback quando aplicável.
- [ ] README/env/changelog atualizados, smoke staging aprovado, sem efeitos externos não autorizados.
- [ ] Decisão e risco residual documentados; falha alta/crítica aplicável impede release.

GitHub: reutilizar issue #1, criar as demais histórias/milestones e Projects somente após aprovação deste plano. WIP 2. Quadro Backlog→Ready→Doing→Review→Done; registrar lead time, ciclo, falhas de release, recuperação e evidência por gate. Não usar pontos como produtividade individual.
