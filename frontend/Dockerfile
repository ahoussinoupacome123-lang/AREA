# AREA web client. Built by the root docker-compose.yml (M2/M4).
#
# Two stages: Vite produces static files, nginx serves them. Nothing from the
# build stage reaches the final image, so node and the 200-odd build packages
# are not in what we ship.

FROM node:22-alpine AS build
WORKDIR /app

# The server address and the fake-server switch are baked in AT BUILD TIME:
# Vite replaces import.meta.env.* in the bundle, and the bundle then runs in a
# browser on the user's machine. That browser reaches the server at the address
# published on the HOST, not at the Compose service name - "server:8080" means
# nothing outside the Docker network.
ARG VITE_API_BASE_URL=http://localhost:8080
ARG VITE_USE_FAKE_API=false
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ENV VITE_USE_FAKE_API=$VITE_USE_FAKE_API

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.js ./
COPY src ./src
# public/ holds the self-hosted fonts, the icons, the web app manifest and the
# service worker. Leaving it out does not fail the build - nginx's SPA
# fallback answers every missing file with index.html and a 200, so the fonts
# silently fell back to the system face and the app could not be installed.
COPY public ./public
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=10s --timeout=3s --retries=5 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
