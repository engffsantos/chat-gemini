# Architecture Decision Records — propostas, não aprovadas

| ADR | Decisão recomendada | Alternativa e trade-off | Validação / gatilho de revisão |
|---|---|---|---|
| ADR-001 | Monólito modular incremental, preservar TXT/API | Microsserviços isolam deploy mas aumentam operação; reescrita perde baseline | H10 testes antes de refactor; revisar se domínios/escala comprovados |
| ADR-002 | JS ESM e Node LTS suportado (24 candidato), Express 5 | TS imediato melhora tipos mas amplia mudança; migrar gradualmente se necessário | H5 npm ci e engine no ambiente alvo |
| ADR-003 | HTML/CSS/JS local sem CDN, Markdown sanitizado | React/Vite se interface complexa; não usar dependência sem ganho | H1/H9 E2E e CSP |
| ADR-004 | Local loopback, modo privado autenticado, cookie opaco server-side | JWT/browser storage aumenta complexidade de revogação; usar solução madura de identidade, não crypto própria | H3; decidir OIDC vs login local antes do piloto |
| ADR-005 | SQLite único processo quando persistência necessária, RAM limitada no modo efêmero | PostgreSQL para múltiplas instâncias; Redis não necessário inicialmente | H3 backup/concorrência; revisar ao escalar |
| ADR-006 | Interface Gemini/fake, modelo GA explicitamente configurado | Preview/alias com mudança silenciosa; proibido default preview | H5/H20, catálogo e Evals |
| ADR-007 | Contexto integral limitado primeiro, FTS5/BM25 antes de vetores | Framework RAG/vetores imediato sem baseline; introduzir por ablação | H7/H17 métricas |
| ADR-008 | Limites globais + ledger reserva/reconciliação e zero budget default | Só rate limit IP ou alerta financeiro não bloqueia custo | H4 teste concorrência; provisionamento autorizado |
| ADR-009 | ACL determinística e contexto não confiável; ferramentas desativadas | Confiar no system prompt não garante autorização | H13 zero bypass crítico |
| ADR-010 | CI fake, Evals reais manualmente autorizados | CI real gasta créditos e expõe segredo | H6/H15 registrar uso zero nesta PR |
| ADR-011 | Dados sintéticos até revisão de termos e privacidade; sem menores no Gemini API | Usar free tier real ou aula com menores conflita com termos atuais | H13, decisão de público, país, tier e retenção |
| ADR-012 | Logs mínimos JSON, requestId, métricas; OTel opcional | Log integral facilita debug mas eleva risco | H11 teste redaction e incidente |
| ADR-013 | Docker em uma instância, staging privado, rollback manual | Serverless com RAM/session local inconsistente; Kubernetes prematuro | H11, escolher hospedagem e validar volumes |
| ADR-014 | Sem múltiplos agentes/provedores até validar piloto | SaaS completo amplia risco e esforço | W9/W11 somente com evidência de necessidade |
| ADR-015 | Branch/PR por história, main protegida, release gate humano | Merge direto fragiliza revisão; automação sem gate não autoriza publicar | H6; proprietário aprova alterações GitHub |

Todas aguardam Fernando. Para aceitar: data, decisor, alternativas, razão, consequências, evidência e link da issue. Decisão não é implementação.
