#!/usr/bin/env bash
# VM 에서 이미지를 받아 띄운다. CD 가 bootstrap.sh 다음에 SSH 로 돌린다.
#
# 넘겨받는 값 (환경 변수)
#   OWNER          GHCR 소유자(소문자)          필수
#   IMAGE_TAG      띄울 이미지 태그(sha-xxxxxxx)  필수
#   DOMAIN         HTTPS 주소. Caddy 가 인증서를 자동 발급·갱신   필수
#   REGISTRY_USER  있으면 표준 입력으로 받은 토큰으로 ghcr.io 에 로그인
#
# DB 비밀번호는 이 VM 에서 처음 한 번 만들어 .env 에 두고 계속 쓴다 — 저장소나 CI 에는 없다.
set -euo pipefail
cd "$(dirname "$0")"

: "${OWNER:?OWNER 가 필요해요}"
: "${IMAGE_TAG:?IMAGE_TAG 가 필요해요}"
: "${DOMAIN:?DOMAIN 이 필요해요}"

log() { printf '[deploy] %s\n' "$*"; }

# 이번 접속에서 docker 그룹이 아직 안 먹었으면 sudo 로
DOCKER="docker"
docker info >/dev/null 2>&1 || DOCKER="sudo docker"

# .env: 한 번 만든 비밀값은 두고, 배포마다 바뀌는 값만 갈아 끼운다
umask 077
touch .env
grep -q '^POSTGRES_PASSWORD=' .env || printf 'POSTGRES_PASSWORD=%s\n' "$(openssl rand -hex 24)" >> .env
grep -v -E '^(OWNER|IMAGE_TAG|DOMAIN)=' .env > .env.next || true
printf 'OWNER=%s\nIMAGE_TAG=%s\nDOMAIN=%s\n' "$OWNER" "$IMAGE_TAG" "$DOMAIN" >> .env.next
mv .env.next .env

if [ -n "${REGISTRY_USER:-}" ]; then
  log "ghcr.io 로그인"
  $DOCKER login ghcr.io -u "$REGISTRY_USER" --password-stdin >/dev/null
fi

log "이미지 받기: $IMAGE_TAG"
$DOCKER compose pull
log "띄우기"
$DOCKER compose up -d --remove-orphans

# CI 토큰은 이번 배포에만 쓰고 남기지 않는다
$DOCKER logout ghcr.io >/dev/null 2>&1 || true
$DOCKER image prune -f >/dev/null

log "API 확인"
for _ in $(seq 1 30); do
  if $DOCKER compose exec -T server wget -qO- http://127.0.0.1:3000/api/health >/dev/null 2>&1; then
    log "API 정상. https://$DOMAIN 인증서는 처음 한 번 발급에 1분쯤 걸릴 수 있어요"
    exit 0
  fi
  sleep 2
done
$DOCKER compose ps
$DOCKER compose logs --tail=80 server
echo "[deploy] 실패: API 가 60초 안에 뜨지 않았어요" >&2
exit 1
