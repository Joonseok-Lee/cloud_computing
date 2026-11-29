# syntax=docker/dockerfile:1
# NestJS API 이미지. CD 가 빌드해 GHCR 에 올리고, VM 은 받기만 한다.

# 컴파일은 러너 아키텍처에서 (ARM 이미지도 QEMU 없이 빠르게)
FROM --platform=$BUILDPLATFORM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# 운영 의존성은 대상 아키텍처로 받는다 (네이티브 모듈이 생겨도 맞는 바이너리)
FROM node:22-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev

FROM node:22-alpine
ENV NODE_ENV=production \
    PORT=3000
WORKDIR /app
COPY --from=build /app/package*.json ./
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
# 시작할 때 적용하는 마이그레이션
COPY --from=build /app/drizzle ./drizzle
# Swagger UI(/api/docs)가 읽는 명세
COPY --from=build /app/api-spec ./api-spec
# 영상 볼륨이 node 사용자 것으로 붙도록 미리 만들어 둔다
RUN mkdir -p /app/data/uploads && chown -R node:node /app/data
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "dist/main.js"]
