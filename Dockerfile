# syntax=docker/dockerfile:1
# Production image: the built app served by nginx, which also forwards /api to
# the Go API (same origin, so the HttpOnly session cookie just works).
#   docker build -t gapcore-web .
#   docker run -p 8081:80 -e API_UPSTREAM=http://api:8080 gapcore-web
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM nginx:1.29-alpine
# Rendered at startup by the image's entrypoint (envsubst on *.template).
ENV API_UPSTREAM=http://api:8080
COPY deploy/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1/healthz || exit 1
