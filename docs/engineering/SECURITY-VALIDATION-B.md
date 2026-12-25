# Validação de segurança — Frente B (Docker, SAST/DAST/SCA, carga)

Data: 2026-12-25. Ambiente: Node v24.22.1, npm 10.9.4, cópia isolada
(`work-sec`), provedor **fake** em tudo — nenhuma chamada real de IA, nenhum
segredo real, orçamento zero. Scripts versionados em `scripts/security/`
(`npm run security:sast|secret|dast|load|runtime`, `npm run sbom`) e job
`security` no CI.

## Bloqueios com evidência (não executado)

- **Docker**: `docker`, `podman`, `buildah`, `nerdctl` ausentes do PATH.
  **Build/run real de imagem NÃO foi executado.** Validação estática +
  simulação de runtime equivalente (abaixo).
- **Semgrep/gitleaks/trivy/syft**: ausentes. SAST e secret scan próprios
  documentados; SBOM gerado por script local a partir do lock.
- **npm audit local**: `403 Forbidden ... policy_denied` do registry neste
  ambiente (medido). Evidência de audit limpo é a do CI (commit b8efda4,
  informado pela missão). Ressalva: o passo de audit no CI tem
  `continue-on-error: true` (M35), então CI verde sozinho não prova audit
  limpo — manter a triagem como decisão pendente.

## 1. Docker (estático + runtime simulado)

Achados e correções no `Dockerfile`/`.dockerignore`:

- Era single-stage → **multi-stage** (`deps` → `runtime`), só
  `node_modules` de produção (`npm ci --ignore-scripts --omit=dev`) e
  arquivos de runtime na imagem final.
- `USER node` já existia; agora `COPY --chown=node:node` em tudo.
- CMD já era exec form (`["node","server.js"]`, sinais chegam ao Node);
  adicionado `STOPSIGNAL SIGTERM`.
- Healthcheck existia; ganhou `--start-period=5s --retries=3`
  (`wget` do BusyBox/Alpine).
- `.dockerignore` ampliado (`scripts`, `agents`, `coverage`, `*.md`,
  `.github`; removida a exceção de `.env.example`).
- **Pinning residual**: `node:22-alpine` é tag flutuante; fixar por digest
  no release (M120) — sem runtime/registry aqui para conferir um digest,
  nenhum foi inventado.
- **Comportamento medido**: `HOST=0.0.0.0` (como o Dockerfile define) sem
  tokens sai com código 1 — `HOST fora de loopback exige APP_ACCESS_TOKEN`.
  É fail-closed por desenho (A1), mas não estava documentado na imagem;
  o Dockerfile agora traz o exemplo completo (tokens distintos ≥32 chars +
  `COOKIE_SECURE=true` ou `ALLOW_INSECURE_HTTP=true` explícito).

Runtime equivalente medido (`security:runtime` + manual):

- `/health` e `/ready`: 200.
- SIGTERM com conexão keep-alive ociosa aberta: exit 0 em **14–15 ms**
  (duas medições). `server.js` ganhou `closeIdleConnections()` explícito e
  timeouts (`headersTimeout` 15s, `keepAliveTimeout` 5s,
  `requestTimeout` ≥120s, acima do timeout do provedor).
- Usuário restrito: cópia somente-leitura em `/tmp` executada como
  `nobody` (uid 65534 via `setpriv`): subiu, `/health`/`/ready` 200, chat
  fake respondeu, SIGTERM encerrou. O app não precisa escrever em disco.
- Não medido: SIGTERM com geração longa em andamento (fake é instantâneo;
  o teto de 10s com `closeAllConnections` é o caminho de força).

## 2. SAST

Sem semgrep: regras core do ESLint (`no-eval`, `no-implied-eval`,
`no-new-func`, `no-script-url`, `no-proto`, `no-extend-native`, `no-caller`,
`no-iterator` — sem plugin novo, para não ampliar a superfície SCA) +
`scripts/security/sast-check.mjs` (10 regras: eval, Function,
child_process/exec/spawn, document.write, outerHTML, Math.random, vm,
prototype pollution, `javascript:`, innerHTML não sanitizado).

Resultado: **26 arquivos, 4.810 linhas, nenhum achado fora da allowlist**
(9 ocorrências justificadas: `child_process` nos próprios scripts de
segurança e os padrões literais dentro do checker). Revisão manual:
único `innerHTML` com conteúdo é o markdown do bot via
`DOMPurify.sanitize` (usuário é `textContent`); sem `eval`/`exec`;
aleatoriedade de sessão/CSRF via `crypto.randomBytes`; comparação de token
com `timingSafeEqual`; contexto confinado com rejeição de symlink.

## 3. DAST local (`security:dast`, servidor real + fake)

40 checks: headers, métodos indevidos (POST/PUT/DELETE/PATCH/TRACE/OPTIONS
→ 404 JSON), cookie HttpOnly+SameSite, CSRF ausente/forjado (403), Origin
externa (403), Host fora da allowlist (403), corpo >256kb (413), mensagem

> 4000 chars (413), JSON inválido (400 sem stack), campo extra (400), XSS
> refletido/armazenado via fake (resposta só JSON + nosniff, sem eco HTML),
> 8 variantes de path traversal (404, sem vazamento), 404 sem stack/caminho,
> rate limit de sessão (200×5 → 429×3 com limite 5/min).

- Antes: **39/40** — faltava `Permissions-Policy`.
- Correção: `Permissions-Policy`, `Cross-Origin-Opener-Policy` e
  `Cross-Origin-Resource-Policy` adicionados. Depois: **40/40 PASS**.
- Achado de código corrigido junto: o rate limit por IP registrava toda
  requisição bloqueada, fazendo array e custo de filtro crescerem sem teto
  dentro da janela (e o Map de IPs nunca era podado). Agora não registra
  além do limite e há teto de 10.000 chaves com poda de expiradas.
- Não executado: XSS em navegador real (sem browser aqui); a defesa é
  CSP + DOMPurify + textContent, revisada no SAST e medida no nível HTTP.

## 4. SCA, secret scan e SBOM

SCA (análise do `package-lock.json`, lockfileVersion 3):

- 184 pacotes (108 produção, 76 dev); todos com `integrity` e `resolved`
  em `registry.npmjs.org`; nenhum sem licença declarada.
- Diretas de produção fixadas exatas: `@google/genai` 1.52.0,
  `dompurify` 3.5.2, `dotenv` 17.4.2, `express` 5.3.0, `marked` 18.4.4;
  dev: `eslint` 10.17.0, `prettier` 3.10.3.
- Overrides `protobufjs ^7.6.6` e `ws ^8.23.4` resolvem no lock para
  7.6.6 e 8.23.4 (caret no manifesto, exato no lock).
- 2 pacotes com install script (`@google/genai`, `protobufjs`):
  mitigado por `npm ci --ignore-scripts` no CI e no Dockerfile; um
  `npm ci` local sem a flag executaria esses scripts.

Secret scan (`security:secret`, 9 padrões de formato completo):

- Árvore versionada (71 arquivos) + histórico (25 commits, ~1.040 KiB de
  diff): **nenhum segredo real**. 1 ocorrência da chave AWS de exemplo
  sintética que estava literal numa fixture de teste — allowlist por
  SHA-256 (valor nunca gravado) para o histórico, e a fixture agora monta
  a chave por concatenação, como as demais.

SBOM (`npm run sbom` → `docs/engineering/evidence/sbom.cdx.json`):

- O SBOM anterior estava **desatualizado** (185 componentes, express
  5.2.1, protobufjs 7.5.6, ws 8.20.0). Regenerado em CycloneDX 1.5:
  **184 componentes** (108 produção/76 dev), hashes SHA-512 do integrity,
  purl, escopo, grafo de dependências e SHA-256 do lock; saída
  determinística e o CI falha se o SBOM commitado divergir do lock.

## 5. Carga, concorrência, isolamento e resiliência (`security:load`)

Método: HTTP contra servidor real com fake (processo único, loopback) +
gateway em processo com stub para timeout/orçamento/concorrência (o fake
instantâneo é isento de orçamento por desenho e não exercita esses tetos;
nenhuma IA real envolvida).

- 20 sessões × 5 chats = 100 concorrentes: **100/100 HTTP 200**, parede
  ~300–320 ms, p50 ~194–204 ms, p95 ~266–276 ms, max ~270–283 ms,
  vazão ~315–332 req/s (duas execuções; latência inclui fila no processo
  único — cada chat faz trabalho síncrono de contexto/retrieval).
- Isolamento sob carga: cada sessão só lista as próprias conversas;
  leitura cruzada por id → 404.
- Payload de 300 kb → 413 e a requisição seguinte volta a 200.
- Rajada de 20 na mesma sessão com limite 5/min: 5×200, 15×429.
- Gateway (stub): teto de concorrência 2 com 10 pedidos → 2 ok,
  8 `CONCURRENCY`; orçamento de provedor real (stub) → `BUDGET`
  fail-closed; timeout de 50 ms contra stub de 300 ms → `TIMEOUT` em
  ~51–52 ms e recuperação imediata na chamada seguinte.

## 6. Testes e lint

- `npm test`: **58/58 PASS**. `npm run lint`: verde (com as regras novas).
- `npm run format:check`: já falhava antes desta frente (20 arquivos de
  docs/dataset no HEAD limpo, verificado em worktree separada); nenhum
  arquivo novo/alterado aqui entra na lista (SBOM gerado entrou no
  `.prettierignore`, como o `traceability.json`). Não foi corrigido por
  estar fora do escopo — fica como dívida registrada.
- `validate:traceability`: OK (122 requisitos).

## Residuais

Build real de imagem e digest da base (M120); pinning das actions do CI
por SHA (`@v4` flutuante); `continue-on-error` do audit (M35); SAST/secret
scan próprios não substituem semgrep/gitleaks quando houver ferramenta;
XSS sem validação em navegador; carga de processo único local não estima
capacidade de produção.
