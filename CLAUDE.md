# 일기 교환 — 에이전트 작업 규칙

React Native 0.88 (CLI, Expo 미사용) · NestJS · Vite React 관리자 웹 · VM 한 대 Docker Compose 배포.

## 반드시 지킬 것

1. **이슈 먼저.** 작업은 GitHub 이슈에 연결한다.
   - 커밋: `<type>(#<이슈>): <내용>` (`.githooks/commit-msg`)
   - 브랜치: `<type>/<이슈>-<설명>`
   - PR 본문: `Closes #<이슈>`
   - 자세한 건 `CONTRIBUTING.md`
2. **TDD.** 테스트를 먼저 쓰고, 의도한 이유로 실패하는 것을 확인한 뒤 최소 구현한다.
3. **시뮬레이터·에뮬레이터를 로컬에서 띄우지 않는다.**
   - `run-ios`, `run-android` 는 실기기(`--device`)로만 쓴다.
   - 네이티브 빌드 확인은 CI `mobile-native-build` 로 넘긴다.
4. **디자인 시스템 토큰만 쓴다.**
   - 색은 디자인 시스템 팔레트(green · sunlight · terracotta · linen)에서 온 토큰으로만 쓴다. 글꼴은 Pretendard 하나다.
   - 일기는 한 장에 17줄, 스크롤하지 않는다. 영상은 5초다.
   - 단, 외부 서비스의 필수 디자인 규칙(카카오 로그인 버튼 가이드 등)은 이 규칙보다 앞선다. 그 컴포넌트에만 예외로 둔다.
5. **비밀값을 커밋하지 않는다.** 배포 값은 GitHub Secrets 와 VM 의 `~/diary/.env` 에만 둔다.
6. **API 는 `/api` 아래에 둔다** (`server/src/app.setup.ts`). 관리자 웹은 `/admin/` 아래에서 빌드한다 (`admin/vite.config.ts`).

## 명령

```sh
# server
npm run lint && npm test && npm run test:e2e && npm run build
# admin
npm run lint && npm run build
# mobile
npm run lint && npm run typecheck && npm test
```

## 배포

`main` 에 `server/` · `admin/` · `deploy/` 가 바뀌면 `.github/workflows/deploy.yml` 이 다음을 한다:

1. 테스트
2. GHCR 이미지
3. SSH 로 `deploy/bootstrap.sh` (Docker 자동 설치)
4. `deploy/deploy.sh`
5. HTTPS 헬스 체크

인증서는 Caddy 가 자동으로 받는다. 자세한 건 `deploy/README.md`.
