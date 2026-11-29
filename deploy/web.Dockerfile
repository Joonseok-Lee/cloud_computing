# syntax=docker/dockerfile:1
# 앞단 웹 이미지: 관리자 웹(admin) 정적 파일 + Caddy(HTTPS 자동 발급·갱신, /api 프록시).
# 빌드 컨텍스트는 저장소 루트다: docker build -f deploy/web.Dockerfile .

FROM node:22-alpine AS admin
WORKDIR /app
COPY admin/package*.json ./
RUN npm ci
COPY admin/ ./
RUN npm run build

FROM caddy:2-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=admin /app/dist /srv/admin
