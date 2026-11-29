#!/usr/bin/env bash
# VM 준비. CD 가 배포할 때마다 SSH 로 먼저 돌린다 — 몇 번 돌려도 결과가 같다.
#   1) Docker Engine·Compose 플러그인이 없으면 Docker 공식 apt 저장소에서 설치
#   2) Docker 서비스 켜기, 접속 사용자를 docker 그룹에 추가
#   3) ufw 가 켜져 있으면 22·80·443 허용 (꺼져 있으면 건드리지 않는다)
#   4) 메모리 2GB 미만이고 스왑이 없으면 2GB 스왑 (실패해도 배포는 계속)
#   5) 마지막 줄에 이 VM 의 CPU 아키텍처를 ARCH=… 로 알린다 (CD 가 이미지 플랫폼과 비교)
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

if command -v snap >/dev/null 2>&1 && snap list docker >/dev/null 2>&1; then
  die "snap 으로 설치된 docker 가 있어요. 'sudo snap remove docker' 뒤 다시 배포하세요"
fi

APT_OPTS=(-o DPkg::Lock::Timeout=300 -o Acquire::Retries=3 -y -q)

# 방금 만든 VM 은 cloud-init·unattended-upgrades 가 apt 를 쥐고 있을 수 있다 → 기다리고, 재시도한다
apt_ready_done=""
apt_ready() {
  [ -n "$apt_ready_done" ] && return 0
  if command -v cloud-init >/dev/null 2>&1; then
    log "cloud-init 끝나기 기다림"
    $SUDO cloud-init status --wait >/dev/null 2>&1 || true
  fi
  # 지난번 설치가 중간에 끊겼으면 dpkg 를 마저 정리
  $SUDO env DEBIAN_FRONTEND=noninteractive dpkg --configure -a || true
  apt_ready_done=1
}
apt_retry() { # apt-get 인자...
  local i
  for i in $(seq 1 10); do
    if $SUDO env DEBIAN_FRONTEND=noninteractive apt-get "${APT_OPTS[@]}" "$@"; then return 0; fi
    log "apt-get $1 실패 ($i/10) — 15초 뒤 다시"
    sleep 15
  done
  die "apt-get $* 이 계속 실패해요"
}
apt_update() { apt_retry -o APT::Update::Error-Mode=any update; }

install_docker_pkgs() { # 패키지...
  apt_ready
  if [ ! -f /etc/apt/keyrings/docker.asc ] || [ ! -f /etc/apt/sources.list.d/docker.list ]; then
    log "Docker 공식 apt 저장소 추가"
    apt_update
    apt_retry install ca-certificates curl
    $SUDO install -m 0755 -d /etc/apt/keyrings
    $SUDO curl -fsSL --retry 5 "https://download.docker.com/linux/${ID}/gpg" -o /etc/apt/keyrings/docker.asc
    $SUDO chmod a+r /etc/apt/keyrings/docker.asc
    # 다른 경로로 넣은 docker 저장소와 Signed-By 가 충돌하지 않게 하나만 둔다
    $SUDO rm -f /etc/apt/sources.list.d/docker.sources
    echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/${ID} ${VERSION_CODENAME} stable" \
      | $SUDO tee /etc/apt/sources.list.d/docker.list >/dev/null
  fi
  # 저장소가 예전에 있었더라도 설치 직전엔 늘 새로 받는다 (실패를 기억하지 않게)
  apt_update
  # 파이프 대신 변수로: grep -q 가 일찍 끝나면 pipefail 이 그걸 실패로 본다
  local policy
  policy=$(apt-cache policy docker-ce 2>/dev/null || true)
  case "$policy" in
    *"Candidate: (none)"* | "") die "docker-ce 패키지를 찾을 수 없어요 (저장소 확인 필요)" ;;
  esac
  log "설치: $*"
  apt_retry install "$@"
}

# 1) Docker Engine — CLI 가 아니라 엔진(서비스 유닛)이 있는지로 판단
if systemctl cat docker.service >/dev/null 2>&1; then
  log "Docker 있음: $($SUDO docker --version 2>/dev/null || echo '?')"
else
  install_docker_pkgs docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi

# 1-1) Compose 플러그인 (엔진은 있는데 compose 만 없는 VM)
if $SUDO docker compose version >/dev/null 2>&1; then
  log "Compose 있음: $($SUDO docker compose version --short)"
else
  install_docker_pkgs docker-compose-plugin
fi

# 2) 서비스와 그룹
$SUDO systemctl enable --now docker >/dev/null
if [ -n "$SUDO" ] && [[ " $(id -nG "$USER") " != *" docker "* ]]; then
  $SUDO usermod -aG docker "$USER"
  log "$USER 를 docker 그룹에 추가 (다음 접속부터 sudo 없이 docker 사용)"
fi

# 3) VM 안 방화벽
if command -v ufw >/dev/null 2>&1 && [[ "$($SUDO ufw status 2>/dev/null || true)" == *"Status: active"* ]]; then
  for rule in 22/tcp 80/tcp 443/tcp 443/udp; do $SUDO ufw allow "$rule" >/dev/null; done
  log "ufw: 22, 80, 443 허용"
fi

# 4) 작은 VM 이면 스왑 — 있으면 좋은 것이라 실패해도 배포를 막지 않는다
mem_kb=$(awk '/^MemTotal:/ {print $2}' /proc/meminfo)
if [ "$mem_kb" -lt 2000000 ] && [ -z "$(swapon --show=NAME --noheadings 2>/dev/null)" ]; then
  log "메모리 $((mem_kb / 1024))MB — 스왑 2GB 추가 시도"
  if {
    { $SUDO fallocate -l 2G /swapfile 2>/dev/null || $SUDO dd if=/dev/zero of=/swapfile bs=1M count=2048 status=none; } &&
      $SUDO chmod 600 /swapfile &&
      $SUDO mkswap /swapfile >/dev/null &&
      $SUDO swapon /swapfile
  }; then
    grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' | $SUDO tee -a /etc/fstab >/dev/null
  else
    log "스왑 생략 (이 VM 에서는 만들 수 없어요)"
    $SUDO swapoff /swapfile 2>/dev/null || true
    $SUDO rm -f /swapfile
  fi
fi

log "준비 끝"
echo "ARCH=$(dpkg --print-architecture)"
