# syntax=docker/dockerfile:1
# 앞단 웹 이미지: Caddy(HTTPS 자동 발급·갱신, /api 프록시) + 정적 파일.
# 빌드 컨텍스트는 저장소 루트다: docker build -f deploy/web.Dockerfile .

FROM node:22-alpine AS admin
WORKDIR /app
COPY admin/package*.json ./
RUN npm ci
COPY admin/ ./
RUN npm run build

FROM caddy:2-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
# 추가 설정 자리 (비어 있으면 아무것도 하지 않는다)
RUN mkdir -p /etc/caddy/conf.d && touch /etc/caddy/conf.d/00-empty.caddy
COPY --from=admin /app/dist /srv/admin
