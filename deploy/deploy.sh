#!/usr/bin/env bash
# VM 에서 이미지를 받아 띄운다. CD 가 bootstrap.sh 다음에 SSH 로 돌린다.
#
# 넘겨받는 값 (환경 변수)
#   OWNER          GHCR 소유자(소문자)          필수
#   IMAGE_TAG      띄울 이미지 태그(sha-xxxxxxx)  필수
#   DOMAIN         HTTPS 주소. Caddy 가 인증서를 자동 발급·갱신   필수
#   REGISTRY_USER  있으면 표준 입력 첫 줄의 토큰으로 ghcr.io 에 로그인
#
# 표준 입력 (명령줄·프로세스 목록에 남지 않게 비밀값은 여기로)
#   1줄  레지스트리 토큰          (없으면 빈 줄)
#   2줄  KAKAO_APP_ID            카카오 앱 ID (빈 줄이면 .env 의 값을 그대로)
#   3줄  KAKAO_ADMIN_KEY         카카오 Admin 키, 연결 끊기 콜백 확인용 (빈 줄이면 .env 의 값을 그대로)
#
# DB 비밀번호와 JWT 서명 키는 이 VM 에서 처음 한 번 만들어 .env 에 두고 계속 쓴다 — 저장소나 CI 에는 없다.
set -euo pipefail
cd "$(dirname "$0")"

: "${OWNER:?OWNER 가 필요해요}"
: "${IMAGE_TAG:?IMAGE_TAG 가 필요해요}"
: "${DOMAIN:?DOMAIN 이 필요해요}"

log() { printf '[deploy] %s\n' "$*"; }

REGISTRY_TOKEN="" NEW_KAKAO_APP_ID="" NEW_KAKAO_ADMIN_KEY=""
if [ ! -t 0 ]; then
  IFS= read -r REGISTRY_TOKEN || true
  IFS= read -r NEW_KAKAO_APP_ID || true
  IFS= read -r NEW_KAKAO_ADMIN_KEY || true
fi

# .env 에는 작은따옴표로 쓴다: compose 가 $ 를 풀지 않는다. 작은따옴표·줄바꿈이 든 값은 받지 않는다
env_quote() {
  case "$2" in
    *"'"* | *$'\n'*) echo "[deploy] 실패: $1 에 작은따옴표나 줄바꿈은 쓸 수 없어요" >&2; exit 1 ;;
  esac
  printf "%s='%s'\n" "$1" "$2"
}

# 이번 접속에서 docker 그룹이 아직 안 먹었으면 sudo 로
DOCKER="docker"
docker info >/dev/null 2>&1 || DOCKER="sudo docker"

# .env: 한 번 만든 비밀값은 두고, 배포마다 바뀌는 값만 갈아 끼운다
umask 077
touch .env
# 비밀값은 처음 한 번만 만든다. 만들기에 실패하면 빈 값을 남기지 않고 멈춘다
ensure_secret() { # 이름 명령
  grep -q "^$1=." .env && return 0
  local v
  v=$(eval "$2")
  [ -n "$v" ] || { echo "[deploy] 실패: $1 을 만들지 못했어요" >&2; exit 1; }
  grep -v "^$1=" .env > .env.next || true
  printf '%s=%s\n' "$1" "$v" >> .env.next
  mv .env.next .env
}
ensure_secret POSTGRES_PASSWORD 'openssl rand -hex 24'
# 바꾸면 그때까지 받은 로그인 토큰이 모두 무효가 된다
ensure_secret JWT_SECRET "openssl rand -base64 48 | tr -d '\n'"
replace="OWNER|IMAGE_TAG|DOMAIN"
[ -n "$NEW_KAKAO_APP_ID" ] && replace="$replace|KAKAO_APP_ID"
[ -n "$NEW_KAKAO_ADMIN_KEY" ] && replace="$replace|KAKAO_ADMIN_KEY"
grep -v -E "^($replace)=" .env > .env.next || true
{
  env_quote OWNER "$OWNER"
  env_quote IMAGE_TAG "$IMAGE_TAG"
  env_quote DOMAIN "$DOMAIN"
  [ -z "$NEW_KAKAO_APP_ID" ] || env_quote KAKAO_APP_ID "$NEW_KAKAO_APP_ID"
  [ -z "$NEW_KAKAO_ADMIN_KEY" ] || env_quote KAKAO_ADMIN_KEY "$NEW_KAKAO_ADMIN_KEY"
} >> .env.next
mv .env.next .env

if [ -n "${REGISTRY_USER:-}" ]; then
  log "ghcr.io 로그인"
  printf '%s' "$REGISTRY_TOKEN" | $DOCKER login ghcr.io -u "$REGISTRY_USER" --password-stdin >/dev/null
  # 중간에 실패해도 CI 토큰을 VM 에 남기지 않는다
  trap '$DOCKER logout ghcr.io >/dev/null 2>&1 || true' EXIT
fi

# 이 VM 에만 두는 추가 설정 자리
mkdir -p conf.d
log "이미지 받기: $IMAGE_TAG"
$DOCKER compose pull
log "띄우기"
$DOCKER compose up -d --remove-orphans

$DOCKER logout ghcr.io >/dev/null 2>&1 || true
$DOCKER image prune -f >/dev/null

log "API·웹 확인"
running() { [ "$($DOCKER inspect -f '{{.State.Running}}' "$($DOCKER compose ps -q "$1")" 2>/dev/null)" = "true" ]; }
for _ in $(seq 1 30); do
  if $DOCKER compose exec -T server wget -qO- http://127.0.0.1:3000/api/health >/dev/null 2>&1 &&
    running web && sleep 3 && running web; then
    log "API·웹 정상. https://$DOMAIN 인증서는 처음 한 번 발급에 1분쯤 걸릴 수 있어요"
    exit 0
  fi
  sleep 2
done
$DOCKER compose ps
$DOCKER compose logs --tail=80 server web
echo "[deploy] 실패: API 또는 웹이 60초 안에 뜨지 않았어요" >&2
exit 1
