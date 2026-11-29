# 일기 교환 — 모바일 앱

React Native 0.88 (CLI, Expo 미사용) · TypeScript. 두 사람이 하루에 한 장씩 일기와 5초 영상을 주고받는다.

```sh
npm ci
npm run lint && npm run typecheck && npm test
npm start               # Metro
npm run ios -- --device # 실기기만 (시뮬레이터·에뮬레이터는 로컬에서 띄우지 않는다)
```

네이티브 빌드 확인은 CI `mobile-native-build` 가 한다.

## API — 링크만 따라간다

- 명세: [`../server/api-spec`](../server/api-spec) (단일 출처).
- 앱이 아는 주소는 [`app.json`](app.json) 의 `apiOrigin` 하나다 (배포한 서버의 `https://<DOMAIN>`, 도메인이 없으면 `https://<IP 점을 대시로>.sslip.io`). 빌드 전에 이 값을 바꾼다. `GET ${API_ORIGIN}/api` 진입점에서 받은 `_links` 만 따라가고, 주소를 만들지 않는다.
- 버튼·행동은 그 링크가 있을 때만 보인다 (`write`, `record`, `accept`, `update`, `prev`/`next` …).
- HAL 클라이언트는 한 곳: [`src/api/client.ts`](src/api/client.ts) — 링크 따라가기(`follow`), 템플릿(`{date}`, `{?month}`), Bearer 토큰(키체인), 오류(`ApiError.messages`), 401이면 토큰을 지우고 진입점부터 다시, 영상 바이트 PUT(`upload`), 재생 주소+헤더(`media`).
- 로그인은 카카오 하나: 진입점(로그인 전)·초대장(로그인 전)의 `kakao-login` 에 카카오 SDK 의 액세스 토큰을 `{ accessToken }` 으로 보낸다. 카카오 SDK 는 [`src/native/kakao.ts`](src/native/kakao.ts) 한 곳에서만 쓴다.
- 서버 없이 화면만 보기: `app.json` 의 `useMock` 을 `true` 로 하면 개발 빌드에서만 [`src/api/mockTransport.ts`](src/api/mockTransport.ts) 가 `server/api-spec/examples/*.json` 그대로 응답한다. 기본은 `false`(실제 서버). 릴리스 번들에는 목이 들어가지 않는다.

## 빌드 값 (저장소에 두지 않는다)

| 이름 | 뜻 | 넣는 곳 |
|---|---|---|
| `KAKAO_APP_KEY` | 카카오 디벨로퍼스의 **네이티브 앱 키** | Android: `./gradlew … -PKAKAO_APP_KEY=…` 또는 환경 변수. iOS: Xcode 빌드 설정 `KAKAO_APP_KEY` (예: `xcodebuild … KAKAO_APP_KEY=…`) |
| `API_HOST` | 초대 링크를 앱으로 여는 호스트 | Android 는 `app.json` 의 `apiOrigin` 에서 읽는다. iOS 는 빌드 설정 `API_HOST` — `app.json` 과 다르면 `src/config.test.ts` 가 실패한다 |

앱 ID 는 iOS 번들 ID · Android applicationId 모두 `kr.ilgigyohwan.app` 이다 (카카오 디벨로퍼스에도 이 값으로 등록). 배포하지 않고 유료 개발자 계정으로 실기기에 바로 빌드해 쓴다 (`npm run ios -- --device`, `npm run android -- --device`). 카카오 로그인이 되려면 `KAKAO_APP_KEY` 를 넣고, 카카오 디벨로퍼스 앱에 iOS 번들 ID · Android 패키지명·키 해시를 등록한다.

초대 링크를 앱으로 바로 열려면(유니버설 링크·앱 링크) 서버(그 호스트)에 `/.well-known/apple-app-site-association` 과 `/.well-known/assetlinks.json` 이 있어야 한다. iOS 는 Associated Domains(`applinks:$(API_HOST)`, `ios/DiaryExchange/DiaryExchange.entitlements`)가 기본으로 켜져 있어 유료 계정의 프로비저닝이 필요하다. 앱은 `apiOrigin` 의 `/api/invitations/…` 링크만 받고, 토큰은 `apiOrigin` 으로 가는 요청에만 붙인다.

## 좌우 넘김

일기 상세(일기 ↔ 영상)와 영상 전체 화면(상대 ↔ 나)은 같은 판정([`src/gestures/swipe.ts`](src/gestures/swipe.ts))을 쓴다.

- 망설이지 않은 손짓: 아주 짧게(10px) 밀어도 그 자리에서 바로 넘어가고, 햅틱도 바로.
- 손가락이 150ms 넘게 멈춘 순간부터는 망설임: 손가락을 따라오기만 하고, 가로 50% 를 넘겨 손을 뗄 때만 넘어간다. 햅틱도 뗄 때.
- 갈 곳이 없는 쪽은 15% 만 따라오다 탄성으로 돌아온다. 햅틱 없음.

## 디자인

**외부 서비스의 필수 디자인 규칙은 우리 디자인 시스템보다 앞선다.** 카카오 로그인 버튼([`src/components/KakaoLoginButton.tsx`](src/components/KakaoLoginButton.tsx))은 [카카오 로그인 디자인 가이드](https://developers.kakao.com/docs/ko/kakaologin/design-guide)대로 그린다: 컨테이너 `#FEE500`, 말풍선 심볼 `#000000`(공식 리소스의 경로 그대로), 레이블 `#000000` 85%, 모서리 12px, 문구 '카카오 로그인', OS 기본 서체. 팔레트 밖 색과 Pretendard 가 아닌 글꼴은 이 버튼에만 있다.

일기 교환 디자인 시스템의 토큰을 [`src/theme/tokens.ts`](src/theme/tokens.ts) 로 옮겼다 (green · sunlight · terracotta · linen 팔레트, 라이트·다크). 글꼴은 Pretendard 한 벌을 [`assets/app/fonts`](assets/app/fonts) 에 번들한다 (iOS `UIAppFonts`, Android 는 `assets.srcDirs`). OFL 라이선스 파일을 함께 둔다.

컴포넌트는 디자인 시스템과 같은 이름·props: `Avatar`, `Badge`, `Button`, `Switch`, `Icon`(이동 표시만), `TabBar`(떠 있는 유리 캡슐), `ExchangeRow`, `SettingsRow`, `DiaryPage`(17줄 한 장, 스크롤 없음, 335px 기준 통째로 확대·축소), `ClipPair`, `ClipViewer`, `Stamp`, `StampCalendar`, `TextField`, `EmptyState`.

## 화면

| 화면 | 파일 | 링크 |
|---|---|---|
| 온보딩 (카카오 로그인) | `AuthScreen` | 진입점 `kakao-login` |
| 교환 목록 (탭) | `ExchangesScreen` | `exchanges` → 줄마다 `today`, '새 교환'은 `invitations` |
| 일기 상세 (일기 · 영상) | `DiaryScreen` | `today` / `day` → 일기는 `_embedded['partner-diary']`, 영상은 일기와 따로 `_embedded['partner-video']` · `['my-video']`. '내 일기 쓰기'는 `write`, 촬영 칩은 그 날의 `record`(내 일기 없이도, 또는 올리다 만 영상의 `upload`), 재생은 영상의 `content` |
| 영상 전체 화면 | `ClipScreen` | 위와 같음 |
| 일기 쓰기 | `WriteScreen` | `write` (POST `{ body }`) |
| 영상 촬영 (전체 프레임, 5초) | `RecordScreen` | 그 날의 `record` (POST 메타) → `upload` (PUT 바이트). 올리기가 실패하면 `upload` 만 다시, 새로 찍었으면 `remove` 뒤 다시 `record` |
| 새 교환 (초대장) | `InviteScreen` | `invitations` → 보낸 초대장의 `share`, 없으면 `create` |
| 받은 초대 | `InviteAcceptScreen` | 공유 링크 그대로 → `accept` · `decline` / `kakao-login` / `exchange` |
| 달력 (탭) | `CalendarScreen` | 교환의 `calendar` (`{?month}`) → `prev` · `next`, 날짜는 `day` → `_embedded.partner` |
| 설정 (탭) · 닉네임 · 계정 삭제 | `SettingsScreen` · `ProfileScreen` · `DeleteAccountScreen` | `settings` → `update` (PATCH), `delete-account` (DELETE, 확인 화면 뒤). 로그아웃은 `me` 의 `logout` (POST) 후 토큰 지우기 |

## 네이티브 라이브러리

RN 0.88 (새 아키텍처 전용)에서 유지되는 판을 골랐다.

| 라이브러리 | 쓰는 곳 |
|---|---|
| `@react-navigation/native` · `native-stack` · `bottom-tabs` 7, `react-native-screens` 4 | 화면 이동 |
| `react-native-safe-area-context` 5 | 안전 영역 |
| `react-native-svg` 15 | 아이콘 |
| `react-native-video` 6 | 영상 재생 (Bearer 헤더) |
| `react-native-vision-camera` 5 (+ `react-native-nitro-modules`, `react-native-nitro-image`) | 촬영 — [`src/native/camera.tsx`](src/native/camera.tsx) 한 곳에서만 쓴다 |
| `react-native-keychain` 11 | 토큰 보관 |
| `@react-native-clipboard/clipboard` | 초대 링크 복사 |
| `@react-native-seoul/kakao-login` 6 | 카카오 로그인 — 구 아키텍처 모듈이라 RN 0.88 의 상호 운용 층으로 돈다. CI 네이티브 빌드로 확인 필요 |
| `react-native-haptic-feedback` 3 (Turbo Module) | 넘김 햅틱 — [`src/native/haptics.ts`](src/native/haptics.ts) |

뒤 흐림(blur)은 RN 0.88 새 아키텍처에서 유지되는 라이브러리가 없어 넣지 않았다. 탭 바는 70% 유리 면 + 가장자리 빛 + 그림자로 그린다.
