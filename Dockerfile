# Imagem local para teste com fake; sem deploy autorizado nesta missão.
# HOST=0.0.0.0 é fail-closed na aplicação: o container só sobe com
# APP_ACCESS_TOKEN e APP_ADMIN_TOKEN distintos (>=32 chars) e
# COOKIE_SECURE=true (atrás de HTTPS) ou ALLOW_INSECURE_HTTP=true explícito
# (só rede local confiável). Sem isso o processo sai com erro de configuração
# — comportamento medido na Frente B, não é defeito da imagem.
# Exemplo (tokens fictícios, gere os seus):
#   docker run --rm -p 3000:3000 \
#     -e APP_ACCESS_TOKEN=<32+ chars> -e APP_ADMIN_TOKEN=<32+ chars> \
#     -e ALLOW_INSECURE_HTTP=true -e LLM_PROVIDER=fake chat-gemini
# Pinning: tag flutuante node:22-alpine; fixar por digest no release
# (M120 pendente de validação — sem runtime neste ambiente p/ conferir).
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --omit=dev && npm cache clean --force

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node package.json server.js ./
COPY --chown=node:node src ./src
COPY --chown=node:node public ./public
# R19: context/ NÃO é embutido na imagem (material do operador não vai para
# registry/CDN). Para usar base própria, monte volume e aponte CONTEXT_DIR:
#   docker run ... -v "$PWD/context:/context:ro" -e CONTEXT_DIR=/context ...
# Sem volume o app sobe com instrução padrão e catálogo vazio (health ok).
USER node
EXPOSE 3000
STOPSIGNAL SIGTERM
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/health || exit 1
CMD ["node", "server.js"]
