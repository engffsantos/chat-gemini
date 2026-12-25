# Imagem local para teste com fake; sem deploy autorizado nesta missão.
# Fixar por digest no release (M120 pendente de validação).
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --omit=dev && npm cache clean --force
COPY server.js ./
COPY src ./src
COPY public ./public
COPY context ./context
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:3000/health || exit 1
CMD ["node", "server.js"]
