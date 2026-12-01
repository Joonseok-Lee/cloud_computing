# 일기 교환

상대와 1:1 로 일기를 주고받는 앱.

- 하루에 한 장(17줄), 스크롤 없이 쓴다. 옆으로 밀면 서로의 5초 영상이 나온다.
- 달력에 도장이 찍힌다. 둘 다 보낸 날은 초록, 한쪽만 보낸 날은 노랑이다.
- 관리자 웹에서 사용자에게 일기와 5초 영상을 바로 보내고, 보낼 알림을 고를 수 있다.

| 폴더 | 무엇 | 기술 |
|---|---|---|
| `mobile/` | 사용자 앱 (모바일 전용) | React Native 0.88 CLI · TypeScript |
| `server/` | API (`/api`) | NestJS · Postgres |
| `admin/` | 관리자 웹 (`/admin`, 웹 전용) | Vite · React · TypeScript |
| `deploy/` | VM 한 대 배포 (Caddy HTTPS · Compose) | Docker |
| `scripts/` | 저장소 설정 (라벨·마일스톤) | gh |

## 시작하기

Node 22 (`.nvmrc`).

```bash
git config core.hooksPath .githooks
```

```bash
cd server && npm ci && npm run start:dev
```

```bash
cd admin && npm ci && npm run dev
```

```bash
cd mobile && npm ci && npm start
```

- 서버는 http://localhost:3000/api/health 에서 확인한다.
- 관리자 웹은 http://localhost:5173/admin/ 에서 열리고, `/api` 는 3000 으로 넘긴다.
- 모바일 앱은 실기기로만 띄운다: `npx react-native run-ios --device`, `run-android`. 로컬에서는 시뮬레이터나 에뮬레이터를 쓰지 않는다. 네이티브 빌드 확인은 CI(`mobile-native-build`)가 한다.

## 작업 규칙

[CONTRIBUTING.md](CONTRIBUTING.md).

순서는 이슈, 브랜치 `<type>/<이슈>-<설명>`, 테스트 먼저, 커밋 `<type>(#<이슈>): <내용>`, PR `Closes #<이슈>`, squash 머지다.

## CI/CD

| 워크플로우 | 언제 | 무엇 |
|---|---|---|
| `server-ci` | `server/` PR, 배포 전 | lint · unit · e2e · build |
| `admin-ci` | `admin/` PR, 배포 전 | lint · build |
| `mobile-ci` | `mobile/` PR·main | lint · typecheck · test |
| `mobile-native-build` | 네이티브 파일 PR, 태그, 수동 | Android release APK · iOS 서명 없는 빌드 |
| `pr-check` | 모든 PR | 제목 `<type>(#n): …`, 본문 `Closes #n` |
| `deploy` | `main` 의 `server/`·`admin/`·`deploy/` 변경, 수동 | 테스트 → GHCR 이미지 → VM 준비(Docker 자동 설치) → 배포 → HTTPS 헬스 체크 |

## 배포

VM 한 대에 Caddy(HTTPS 자동) · NestJS · Postgres 를 Compose 로 띄운다. VM 에 SSH 로 들어갈 필요는 없다. 처음 한 번 할 일은 클라우드 방화벽 80·443 열기와 GitHub 시크릿 넣기다.

[deploy/README.md](deploy/README.md).

## 마일스톤

| | |
|---|---|
| M0 개발 환경 | 저장소 규칙, CI/CD, VM 자동 배포, 디자인 토큰 이식 |
| M1 계정과 초대 | 가입·로그인, 초대장 링크, 수락·거절 |
| M2 일기 교환 | 교환 목록, 17줄 한 장 쓰기·읽기 |
| M3 5초 영상 | 전체 프레임 촬영, 세로 클립, 전체 화면 재생·제스처 |
| M4 달력과 알림 | 교환 도장, 날짜별 보기, 푸시 |
| M5 관리자 웹 | 전체 사용자, 바로 보내기, 알림 고르기 |
| M6 출시 준비 | TestFlight·Play 내부 테스트, 오류 수집, 백업 |

라벨과 마일스톤은 `scripts/setup-github.sh` 로 GitHub 에 만든다.
