# Changelog

## 1.1.0 — em desenvolvimento local (branch de integração, sem release)

- Segurança: sanitização de Markdown (DOMPurify local), CSP e cabeçalhos,
  remoção de CDN, `.gitignore`/`.env.example`, copy honesta.
- Fundação: backend modular em `src/`, versões fixadas, scripts
  start/test/lint/format, testes com provedor fake, CI.
- Sessões isoladas por cookie HttpOnly com CSRF, login opcional por token,
  limites de requisição/concorrência e orçamento de tokens fail-closed.
