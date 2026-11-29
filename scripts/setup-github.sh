#!/usr/bin/env bash
# GitHub 저장소의 라벨과 마일스톤을 맞춘다. 몇 번 돌려도 결과가 같다 (있으면 고치고, 없으면 만든다).
# 필요: gh 로그인 (gh auth status). 실행: scripts/setup-github.sh [owner/repo]
set -euo pipefail

REPO="${1:-$(gh repo view --json nameWithOwner -q .nameWithOwner)}"
echo "대상: $REPO"

label() { # 이름 색 설명
  gh label create "$1" --repo "$REPO" --color "$2" --description "$3" --force >/dev/null
  echo "  라벨 $1"
}

echo "라벨"
# 색은 디자인 시스템 팔레트(green·sunlight·terracotta·linen)에서
label "type:feat"     "4F7A3A" "새 기능"
label "type:fix"      "B5532F" "버그 수정"
label "type:chore"    "8C8577" "설정·잡일"
label "type:docs"     "C9C2B2" "문서"
label "type:test"     "7FA867" "테스트"
label "type:refactor" "A39B8A" "동작은 그대로, 구조만"
label "type:perf"     "D9A21B" "성능"
label "type:ci"       "5E574A" "CI·CD·배포"
label "area:mobile"   "DDEBD3" "React Native 앱"
label "area:server"   "F6E7BF" "NestJS API"
label "area:admin"    "F3DCD2" "관리자 웹"
label "area:design"   "EFEBE2" "디자인 시스템·와이어프레임"
label "area:ci"       "E4DFD4" "워크플로우·VM"
label "priority:high" "B5532F" "먼저"
label "priority:low"  "C9C2B2" "나중에"
label "status:blocked" "8C3B1F" "다른 일이 끝나야 진행"

milestone() { # 제목 설명
  local number
  number=$(gh api "repos/$REPO/milestones?state=all&per_page=100" \
    --jq ".[] | select(.title == \"$1\") | .number")
  if [ -n "$number" ]; then
    gh api -X PATCH "repos/$REPO/milestones/$number" -f description="$2" >/dev/null
    echo "  마일스톤 $1 (갱신)"
  else
    gh api -X POST "repos/$REPO/milestones" -f title="$1" -f description="$2" >/dev/null
    echo "  마일스톤 $1 (생성)"
  fi
}

echo "마일스톤"
milestone "M0 개발 환경"   "저장소 규칙, CI/CD, VM 자동 배포(HTTPS), 디자인 시스템 토큰을 앱·관리자 웹으로"
milestone "M1 계정과 초대" "가입·로그인, 일기 교환 초대장 링크 공유, 초대 수락·거절"
milestone "M2 일기 교환"   "교환 목록(DM 형식, 교환 완료 칩), 한 장(17줄) 일기 쓰기·읽기, 빈 화면"
milestone "M3 5초 영상"    "전체 프레임 촬영 5초 제한, 세로 클립(HH:mm·00:00·눌러서 촬영), 전체 화면 재생과 제스처"
milestone "M4 달력과 알림" "교환 도장(둘 다 초록·한쪽 노랑), 날짜를 눌러 상대 일기 보기, 푸시 알림"
milestone "M5 관리자 웹"   "전체 사용자 보기, 링크·수락 없이 바로 일기 보내기, 보낼 알림 고르기"
milestone "M6 출시 준비"   "TestFlight·Play 내부 테스트, 오류 수집, DB 백업, 운영 점검"

echo "끝"
