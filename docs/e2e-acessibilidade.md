# E2E e acessibilidade — o que roda onde (honesto)

Duas camadas, nomes sem maquiagem:

| Camada                     | Comando                | Onde roda                            | O que prova                                                                 |
| -------------------------- | ---------------------- | ------------------------------------ | --------------------------------------------------------------------------- |
| Integração HTTP+DOM        | `npm run test:e2e:dom` | Qualquer lugar, sem baixar navegador | Fluxos reais contra o servidor local (fake) executando a página no jsdom    |
| Acessibilidade (axe/jsdom) | `npm run test:a11y`    | Idem                                 | axe-core sem violações detectáveis em jsdom + checagens manuais estruturais |
| E2E navegador real         | `npm run test:e2e`     | CI (Chromium baixável)               | Download real, teclado/foco, layout mobile, contraste computado pelo axe    |

Nenhuma camada declara conformidade WCAG. Ferramenta automática detecta uma
parte dos problemas; leitor de tela real e revisão manual continuam pendentes.

## Por que jsdom local (evidência, 2026-12-25)

`@playwright/test@1.66.1` instalou via npm, mas o download do navegador
falhou repetidamente neste ambiente:

```text
$ npx playwright install chromium
Downloading Chrome for Testing 161.0.8219.4 (playwright chromium v1260)
  from https://cdn.playwright.dev/builds/cft/161.0.8219.4/linux64/chrome-linux64.zip
Error: Request to https://cdn.playwright.dev/.../chrome-linux64.zip timed out after 30000ms
```

Duas tentativas completas com o mesmo timeout de 30 s (terceira interrompida
aos 180 s); `~/.cache/ms-playwright` ficou sem navegador e
`npx playwright test` falha com `Executable doesn't exist at
.../chromium_headless_shell-1260/...`. A coleta funciona
(`npx playwright test --list` lista os 7 testes), a execução não.

Por isso `tests-dom/` é a alternativa executável aqui — e ela **não** é
Playwright: é jsdom executando HTML/CSS/JS reais servidos pelo servidor
Express local, com cookie de sessão + CSRF e streaming SSE reais. Os shims
(fetch ponteado para o Node com jar de cookie, captura de download) e os
limites (sem layout, pintura, contraste computado ou foco visual) estão
documentados em `tests-dom/harness.js`.

## Acessibilidade: achados e correções

Antes (axe-core 4.14.1 em jsdom, tags wcag2a/aa, wcag21a/aa, best-practice):
**0 violações**, 4 `incomplete` na página inicial e 5 após uma resposta —
incluindo `aria-prohibited-attr` em `#chat` (div com `aria-label` sem role).

Correções aplicadas:

- `#chat` ganhou `role="log"` (some o `aria-prohibited-attr`).
- `<main>` vem antes da barra lateral no DOM: o `h1` passa a ser o primeiro
  título (antes os `h2` da lateral vinham antes), a ordem de tabulação
  começa pelo conteúdo e, no celular, o chat aparece antes das conversas.
  No desktop a grade CSS recoloca a lateral à esquerda.
- Contraste: texto branco da conversa atual sobre `#8b5cf6` era **4,23:1**
  (abaixo de 4,5:1 para texto de 14 px) → `#7c3aed` (**5,7:1**), com peso e
  sombra interna para não depender só de cor. Placeholder e borda dos campos
  reforçados.
- Região `role="status"` visualmente oculta anuncia exportação, nova
  conversa, exclusão e limpeza para leitores de tela.
- Títulos de seção visualmente ocultos (`Conversa`, `Como funciona`) e
  cartões rebaixados para `h3`, sem saltos de hierarquia.

Depois: **0 violações**; `incomplete` restantes são limitação do jsdom
(`color-contrast`, `landmark-one-main`, `page-has-heading-one`,
`label-content-name-mismatch` — sem layout/pintura o axe não confirma).
Contraste dos pares críticos é asseverado por cálculo a partir do CSS em
`tests-dom/accessibility.dom.test.js`; o contraste computado de verdade roda
no teste axe do Playwright.

## CI

O trecho de workflow pendente (jobs `e2e` e `security`, aditivo ao workflow
remoto atual) está consolidado em um único lugar:
`docs/engineering/FINAL_ENGINEERING_REPORT.md`, seção "Trecho de workflow CI
pendente para Fernando". Não duplicar aqui para não divergir.

Os testes E2E forçam `LLM_PROVIDER=fake` (ver `playwright.config.js`):
nenhuma chamada a provedor real de IA, nenhuma chave necessária.
