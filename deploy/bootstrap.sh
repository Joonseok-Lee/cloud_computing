#!/usr/bin/env bash
# VM 준비. CD 가 배포할 때마다 SSH 로 먼저 돌린다 — 몇 번 돌려도 결과가 같다.
#   1) Docker Engine·Compose 플러그인이 없으면 Docker 공식 apt 저장소에서 설치
#   2) Docker 서비스 켜기, 접속 사용자를 docker 그룹에 추가
#   3) ufw 가 켜져 있으면 22·80·443 허용 (꺼져 있으면 건드리지 않는다)
#   4) 메모리 2GB 미만이고 스왑이 없으면 2GB 스왑
# 지원: Ubuntu, Debian. 비밀번호 없이 sudo 할 수 있는 사용자(클라우드 VM 기본 계정)로 실행.
# 클라우드 콘솔의 보안 그룹(방화벽)은 VM 안에서 바꿀 수 없다 — 80·443 은 콘솔에서 한 번 열어 둔다.
set -euo pipefail

log() { printf '[bootstrap] %s\n' "$*"; }
die() { printf '[bootstrap] 실패: %s\n' "$*" >&2; exit 1; }

SUDO=""
if [ "$(id -u)" -ne 0 ]; then
  SUDO="sudo"
  $SUDO -n true 2>/dev/null || die "비밀번호 없이 sudo 를 쓸 수 있어야 해요 (클라우드 VM 기본 계정으로 접속하세요)"
fi

[ -r /etc/os-release ] || die "/etc/os-release 가 없어 OS 를 알 수 없어요"
# shellcheck disable=SC1091
. /etc/os-release
case "${ID:-}" in
  ubuntu | debian) ;;
  *) die "지원하지 않는 OS: ${ID:-unknown} (Ubuntu·Debian 만)" ;;
esac

APT="$SUDO env DEBIAN_FRONTEND=noninteractive apt-get -o DPkg::Lock::Timeout=300 -y -q"

add_docker_repo() {
  [ -f /etc/apt/sources.list.d/docker.list ] && return 0
  log "Docker 공식 apt 저장소 추가"
  $APT update
  $APT install ca-certificates curl
  $SUDO install -m 0755 -d /etc/apt/keyrings
  $SUDO curl -fsSL "https://download.docker.com/linux/${ID}/gpg" -o /etc/apt/keyrings/docker.asc
  $SUDO chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/${ID} ${VERSION_CODENAME} stable" \
    | $SUDO tee /etc/apt/sources.list.d/docker.list >/dev/null
  $APT update
}

# 1) Docker Engine
if command -v docker >/dev/null 2>&1; then
  log "Docker 있음: $(docker --version)"
else
  add_docker_repo
  log "Docker Engine 설치"
  $APT install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi

# 1-1) Compose 플러그인 (Docker 는 있는데 compose 만 없는 VM)
if $SUDO docker compose version >/dev/null 2>&1; then
  log "Compose 있음: $($SUDO docker compose version --short)"
else
  add_docker_repo
  log "Compose 플러그인 설치"
  $APT install docker-compose-plugin
fi

# 2) 서비스와 그룹
$SUDO systemctl enable --now docker >/dev/null
if [ -n "$SUDO" ] && ! id -nG "$USER" | tr ' ' '\n' | grep -qx docker; then
  $SUDO usermod -aG docker "$USER"
  log "$USER 를 docker 그룹에 추가 (다음 접속부터 sudo 없이 docker 사용)"
fi

# 3) VM 안 방화벽
if command -v ufw >/dev/null 2>&1 && $SUDO ufw status | grep -q "Status: active"; then
  for rule in 22/tcp 80/tcp 443/tcp 443/udp; do $SUDO ufw allow "$rule" >/dev/null; done
  log "ufw: 22, 80, 443 허용"
fi

# 4) 작은 VM 이면 스왑
mem_kb=$(awk '/^MemTotal:/ {print $2}' /proc/meminfo)
if [ "$mem_kb" -lt 2000000 ] && [ -z "$(swapon --show=NAME --noheadings)" ]; then
  log "메모리 $((mem_kb / 1024))MB — 스왑 2GB 추가"
  $SUDO fallocate -l 2G /swapfile
  $SUDO chmod 600 /swapfile
  $SUDO mkswap /swapfile >/dev/null
  $SUDO swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' | $SUDO tee -a /etc/fstab >/dev/null
fi

log "준비 끝"
