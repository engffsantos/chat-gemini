# Segurança

Encontrou uma falha? Não abra issue pública com detalhes exploráveis nem com
segredos. Avise o mantenedor pelo canal privado do GitHub (Security Advisories
do repositório, se habilitado) ou diretamente, descrevendo impacto e passos
com dados sintéticos.

Escopo atual: protótipo local educacional, não publicado em produção.
Chaves de API nunca devem ir para o repositório, logs ou navegador; se uma
chave for exposta, revogue-a no provedor imediatamente e avise o mantenedor.

Modelo de acesso atual (single-user honesto): sem tokens, só loopback é
admin local; `APP_ACCESS_TOKEN` é barreira compartilhada, **não identidade**
— todos os portadores são o mesmo principal `access-user`, sem revogação
individual. Curadoria de conhecimento e agentes exige `APP_ADMIN_TOKEN`.
Multiusuário de verdade exige OIDC (decisão D3 em
`docs/engineering/DECISIONS-D1-D10.md`).
