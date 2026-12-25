# Referências e decisões de evidência — consulta 25/12/2026

Fontes oficiais consultadas via busca/abertura em 25/12. Páginas dinâmicas exigem revalidação no momento de implementar. Não declarar conformidade ou certificação.

| Fonte | Aplicação |
|---|---|
| [OWASP GenAI Top 10 2026](https://genai.owasp.org/top-10-for-llm-applications-2026/) | M38–50, M90–95; injeção, exposição, cadeia, consumo |
| [OWASP API Security 2023](https://owasp.org/API-Security/editions/2023/en/0x11-t10/) | M3,M4,M30–33,M43 |
| [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/) (5.0.0 na página) | requisitos verificáveis HTTP/auth; mapear IDs granulares em PR de implementação |
| [NIST AI 600-1](https://www.nist.gov/publications/artificial-intelligence-risk-management-framework-generative-artificial-intelligence) | ciclo governar/mapear/medir/gerir, Evals e riscos |
| [NIST SP 800-218A](https://csrc.nist.gov/pubs/sp/800/218/a/final) | desenvolvimento seguro, governança de cadeia e IA; aplicar proporcionalmente a integrador |
| [Express Security](https://expressjs.com/advanced/best-practice-security/) | TLS, cabeçalhos, cookies e triagem dependências |
| [Marked](https://marked.js.org/) | parser não sanitiza; M1/M5 |
| [Node releases](https://nodejs.org/en/about/previous-releases) | escolher LTS suportado e patch |
| [npm ci](https://docs.npmjs.com/cli/commands/npm-ci/) | lock obrigatório e instalação limpa; falha se dependências não correspondem |
| [GitHub protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches) | PR e checks exigidos; confirmar permissão/config |
| [WCAG 2.2](https://www.w3.org/TR/WCAG22/) | acessibilidade alvo AA, revisão manual além de scanner |
| [Gemini modelos](https://ai.google.dev/gemini-api/docs/models), [deprecations](https://ai.google.dev/gemini-api/docs/deprecations) | preview atual sem data de desligamento anunciada na consulta; substituto indicado gemini-3.6-flash; gemini-2.5-flash redirecionado desde 01/12/2026 segundo docs; não fixar novo default sem validar conta e compatibilidade |
| [Gemini API key](https://ai.google.dev/gemini-api/docs/api-key) | auth keys padrão para novas chaves AI Studio desde 28/05/2026; chaves padrão irrestritas rejeitadas; revisar restrições |
| [Gemini tokens](https://ai.google.dev/gemini-api/docs/tokens) | contagem input e usage; não usar caracteres como cobrança exata |
| [Gemini rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) | RPM/TPM/RPD por projeto; painel específico necessário |
| [Gemini caching](https://ai.google.dev/gemini-api/docs/caching) | capacidades/TTL/custo mudam com modelo, não assumir desconto universal |
| [Gemini troubleshooting](https://ai.google.dev/gemini-api/docs/troubleshooting) | mapear erros sem expor raw error |
| [Gemini termos](https://ai.google.dev/gemini-api/terms) | vigência 23/03/2026; restrição etária, unpaid sem PII/confidencial, revisão humana possível; revisão jurídica/conta pendente |
| [GitHub Advisory Database](https://github.com/advisories) | advisories específicos no AUDIT, triagem parcial |

Referências complementares propostas, sem revisão integral nesta rodada: MITRE ATLAS, SLSA, OpenSSF, ISO 25010, OpenTelemetry, Twelve-Factor, DORA, LGPD e guias ANPD. Não atribuir compliance ou mapeamento exaustivo a esses referenciais. Preços, quotas da conta, disponibilidade real, status de secret scanning, alcance de vulnerabilidades transitivas e requisitos específicos de LGPD dependem de validação posterior; nenhuma API de IA chamada.
