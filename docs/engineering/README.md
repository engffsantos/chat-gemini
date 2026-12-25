# Chat-Gemini — guia de engenharia v2.1 (proposta revisada)

25/12/2026 · Proprietário: Fernando F. Santos. Baseline 65f93f2127435cf596f5dae86c623c0688355d5c. Esta branch é documentação exclusivamente; **nenhuma implementação, merge, deploy ou inferência real**. NO-GO para publicação na baseline.

## Leitura recomendada

1. [Auditoria](AUDIT.md): oito arquivos, histórico, achados, inventário lock e advisories.
2. [Arquitetura](ARCHITECTURE.md): monólito modular, contratos, sessão, conhecimento, orçamento.
3. [Threat model](THREAT-MODEL.md): STRIDE/GenAI, ativos, riscos, dados e controles.
4. [Requisitos e rastreabilidade](REQUIREMENTS-TRACEABILITY.md): 122 IDs preservados, critérios individuais.
5. [Roadmap](ROADMAP.md): 7 épicos, 20 histórias, 12 waves, gates e DoD.
6. [Testes e Evals](EVALUATION-TEST-STRATEGY.md): software, segurança e IA, dataset planejado.
7. [ADRs](ADRS.md): 15 propostas.
8. [Operação](OPERATIONS.md): SLOs candidatos, orçamento, deploy e incidentes.
9. [Referências](REFERENCES.md): fontes consultadas e limites.

## Escopo aprovado nesta PR

Somente documentar. Recomenda-se preservar o projeto educacional/local e validar um piloto privado antes de ampliar. Não confundir com EasyChat comercial. Não usar Gemini API com turmas menores de 18 anos; confirmar condições contratuais antes de ofertar. Sem publicação automática na Sprint 2: P0 de IA, isolamento, custos, segurança e operação ainda pendentes.

## Decisões pendentes

- D1: projeto didático local adulto ou piloto comercial privado? Público-alvo e elegibilidade etária.
- D2: operação fake/local vs Gemini real; tier, modelo GA, quotas, auth key e orçamento máximo (hoje nenhuma autorização de consumo).
- D3: identidade (OIDC ou login local maduro), papéis e política de acesso.
- D4: dados/classificação, retenção, backup, conta/provedor, aviso de privacidade; revisão jurídica se necessário.
- D5: runtime Node LTS e política de dependências/licenças; corrigir manifest/lock.
- D6: implantação local, VPS ou outro ambiente e SLO/RPO/RTO; nenhuma publicação agora.
- D7: aprovar metas Evals, critérios de entrada em produção, orçamento de experimentos; 300 casos apenas planejados.
- D8: aprovar expansão RAG/multiagente/provedores apenas após evidência; não implementar tudo agora.
- D9: proteção main, scanner GitHub, CI e revisão independente; integração retornou 403 para detalhes de proteção. Reutilizar issue H2 #1; não criar novas issues/milestones até revisar este plano.
- D10: validar alcance de advisories, scanner de todos os componentes, testes de instalação e browser.

Estado: auditoria estática e documentação concluídas; validações executáveis, gates, decisões e todos os requisitos funcionais pendentes. Nenhuma nota numérica de maturidade apresentada como medição; nenhum teste real ou CVE explorado.
