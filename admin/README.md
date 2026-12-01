# 관리자 웹

Vite + React + TypeScript. 배포에서는 Caddy 가 `https://<도메인>/admin/` 에 정적으로 서빙한다 (`deploy/web.Dockerfile`).

## 명령

```sh
npm run dev      # 목 어댑터로 띄운다 — 서버 없이 캡처한 예시 JSON 으로 동작
npm run dev:api  # 실제 서버. /api 를 localhost:3000 (server 의 npm run start:dev) 으로 넘긴다
npm run lint && npm test && npm run build
```

관리자는 로그인하지 않는다. 첫 화면에 서버의 `ADMIN_TOKEN` 을 넣으면 이 브라우저(localStorage)에 남고,
모든 요청에 `Authorization: Bearer` 로 붙는다. 목 어댑터의 토큰은 `src/mock/transport.ts` 의 `MOCK_ADMIN_TOKEN`.

## 화면

| 화면 | 들어가는 링크 | 와이어프레임 |
| --- | --- | --- |
| 관리자 토큰 | 토큰을 붙여 진입점 → `me` → `admin` (401 이면 "토큰이 맞지 않아요", admin 이 없으면 "관리자 토큰이 아니에요") | — |
| 사용자 | `admin` → `users` (`prev`·`next` 로 쪽 넘김) | AdminUsers |
| 사용자 상세 | 사용자 `self` → `exchange` → `today` → `_embedded.mine` | AdminUserDetail |
| 사용자 상세 (교환 없음) | `exchange` 링크가 없을 때 | AdminUserDetailEmpty |
| 일기 바로 보내기 | 사용자 `send-diary` (POST `{ body }`) · `send-video` (POST `{ durationMs, recordedAt, contentType }` → 받은 영상의 `upload` 로 파일 바이트 PUT). 올리다 만 영상은 사용자의 `today-video` 로 이어 올리고, 다른 파일이면 `remove` 뒤 `send-video` 를 다시 받는다. 셋 중 하나만 있어도 받는 사람이다. 고른 영상은 30MB · 5초를 넘으면 막는다 (길이는 mp4 · mov 상자에서 바로, 그 밖은 `<video>` 로 — `src/video/duration.ts`) | AdminSend |
| 보낼 알림 고르기 | `admin` → `notifications` → 각 종류의 `enable` · `disable` | — |

## 구조

- `src/hal/client.ts` — API 를 부르는 유일한 곳. 진입점 `GET /api` 에서 시작해 `_links` 만 따라간다.
  버튼은 링크가 있을 때만 그린다 (`hasLink`). 401 이면 토큰을 지우고 토큰 넣는 화면으로 돌아간다.
- `src/mock/transport.ts` — 서버 대신 예시 JSON 을 돌려주는 목. 사용자 API 는 `server/api-spec/examples/`, 관리자 API 는 `src/mock/examples/`. 개발(`npm run dev`)과 테스트에서 쓴다.
  배포 빌드에는 들어가지 않는다.
- `src/design-system/` — 디자인 시스템(`window.Ilgi`) 의 `tokens.css` · `bundle.css` · `bundle.js` · Pretendard 를 그대로 복사했다.
  고치지 말고 디자인 시스템에서 다시 받는다. 화면은 이 컴포넌트와 토큰만 쓴다 (`src/admin.css` 는 배치만).
