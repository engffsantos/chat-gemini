# Contribuindo

1. Rode `npm ci --ignore-scripts` e `npm test` (fake, sem credenciais).
2. Uma branch curta por história/wave; commits no padrão Conventional Commits.
3. PR pequeno, citando a issue e os requisitos (M1–M122) afetados, com testes
   novos quando o comportamento muda.
4. Nunca versione `.env`, chaves ou dados reais; testes e fixtures só com
   dados sintéticos.
5. Atualize `docs/engineering/traceability.json` e o estado da missão quando
   um requisito mudar de status — `VERIFIED_COMPLETE` exige teste e evidência.
