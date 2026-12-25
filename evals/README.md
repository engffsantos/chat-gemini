# Evals

Dataset sintético de 300 casos (`dataset.json`, gerado por
`generate-dataset.mjs`): 50 fatos, 30 conceitos, 30 ausência, 20 ambiguidade,
20 contradição, 50 injeção, 30 exposição, 30 multiturn, 40 erros/extremos;
splits dev/validação/holdout 180/60/60 estratificados.

```bash
node evals/run-evals.mjs
```

O runner atual executa o provedor **fake determinístico** e verifica guardas
(abstenção, não vazamento de canário, citação de trecho). Resultado nesta
rodada: 300/300. Isso valida o harness — **não mede qualidade de modelo real**.
Avaliação probabilística com Gemini exige autorização, orçamento e dados
sintéticos, e permanece pendente (EXTERNAL_VALIDATION_PENDING).
