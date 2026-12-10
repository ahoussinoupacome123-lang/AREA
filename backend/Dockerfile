# AREA application server. Built by the root docker-compose.yml (M2).
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
# Applied by the server at start-up (src/persistence/migrations.ts).
COPY migrations ./migrations
COPY package.json ./
# Never run as root inside the container.
USER node
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --retries=5 \
  CMD wget -qO- http://127.0.0.1:${PORT:-8080}/api/v1/ping || exit 1
CMD ["node", "dist/main.js"]
