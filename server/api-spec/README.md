# 일기 교환 API 명세

이 폴더가 API 의 **단일 출처**다. 프론트엔드는 이것만 보고 만든다.

| 파일 | 내용 |
|---|---|
| [`openapi.yaml`](openapi.yaml) | OpenAPI 3.1. 모든 경로와 스키마가 들어 있다. 응답 스키마마다 HAL `_links`(rel별 href·method·title)와 `_embedded` 가 있고, 언제 어떤 링크가 붙는지 `description` 에 적었다 |
| [`examples/*.json`](examples/) | 화면별 대표 응답. 실제 서버를 진입점부터 링크로 따라가며 캡처했다. 목(mock)으로 그대로 써도 된다 |
| 이 문서 | 흐름, rel 목록, 상태별 행동 링크 표, 화면별 예시 |

예시는 `CAPTURE_EXAMPLES=1 npx vitest run --config ./vitest.config.e2e.ts test/capture-examples.e2e-spec.ts` 로 다시 만든다. 예시에 나오는 id 는 캡처할 때 만든 uuid 다. 날짜는 서울 기준 2026-11-28(첫날)과 11-29(둘째 날)이다.
`createdAt` 같은 시각은 캡처한 실제 시각이라 날짜와 어긋나 보일 수 있다. 토큰은 가짜 값으로 바꿨다.
공유 링크는 `PUBLIC_URL=https://diary.example.com` 일 때 모양이다.

## 규칙 다섯 가지

1. **진입점은 `GET /api` 하나.** 주소를 조립하지 않는다. 받은 `href` 를 그대로 쓴다.
2. **응답은 HAL** (`Content-Type: application/hal+json`).
   ```json
   {
     "date": "2026-11-28",
     "_links": {
       "self":  { "href": "/api/diaries/9f…", "title": "아리님의 2026-11-28 일기" },
       "edit":  { "href": "/api/diaries/9f…", "method": "PATCH", "title": "오늘 일기 고치기" },
       "day":   { "href": "/api/exchanges/1c…/days/{date}", "templated": true, "title": "…" }
     },
     "_embedded": { "video": { "…": "…", "_links": { } } }
   }
   ```
   - `method` 가 없으면 GET, 있으면 그 메서드로 부른다. 본문은 JSON (영상 바이트만 예외).
   - `templated: true` 면 RFC 6570 템플릿이다. 이 API 는 두 모양만 쓴다: `{date}` (경로), `{?month}` (쿼리, 비우면 빠짐).
   - `type` 은 그 링크가 주고받는 미디어 타입 (영상 `upload` · `content`).
   - `title` 은 사람이 읽는 설명이다. 화면 문구로 써도 된다.
   - 목록은 `_embedded.<이름>` 배열이다. 비었으면 `[]` 이거나 `_embedded` 자체가 없을 수 있다.
3. **링크가 있으면 할 수 있고, 없으면 못 한다.** 버튼을 보일지 말지는 링크가 있는지로 정한다.
   (예: `write` 가 없으면 '오늘 일기 쓰기' 버튼을 숨긴다.)
4. **로그인은 카카오 하나.** 온보딩 화면의 카카오 버튼 → 앱이 카카오 SDK 로 로그인 → 받은 카카오 액세스 토큰을 `kakao-login` 으로 보낸다 → 이 API 의 `accessToken` 을 저장해 두고 모든 요청에 `Authorization: Bearer <accessToken>` 로 붙인다. 처음이면 그때 가입된다(`isNewUser: true`).
   로그아웃은 토큰을 지우면 끝이다. 401 이 오면 토큰을 지우고 온보딩(진입점)부터 다시.
5. **오류는 Nest 기본 JSON**: `{ "statusCode": 400, "message": ["body: 일기는 한 장에 17줄까지예요"], "error": "Bad Request" }`.
   `message` 는 문자열이거나 문자열 배열이다. 400 검증 실패, 401 로그인 필요, 403 권한 없음, 404 없음(남의 것도 404), 409 이미 함(같은 날 두 번, 끝난 초대장, 동시에 올린 영상), 413 파일이 큼, 415 Content-Type 다름, 416 영상 범위 밖, 429 너무 자주 시도함(카카오 로그인, `Retry-After` 초 뒤에 다시), 502 카카오에 연결 못 함, 503 서버에 카카오 설정 없음.

## 흐름 — 진입점에서 링크만 따라가기

```
GET /api                                  (로그인 전)  → kakao-login          ← 온보딩 화면
  └ kakao-login  POST {accessToken: 카카오 SDK 토큰} → { accessToken, isNewUser, _links: root, me }
GET /api                                  (로그인 후)  → me, exchanges, calendar, invitations, settings, notifications

초대
  invitations → create (POST)             → 초대장 { status: pending, _links: share, cancel }
  share.href 를 상대에게 보낸다 (절대 주소, 그 자체가 API 자원)
  상대가 share.href 를 GET
    ├ 로그인 전 → kakao-login  (하고 나서 같은 링크를 다시 GET)
    └ 로그인 후 → accept, decline
  accept (POST) → { status: accepted, _links: exchange }

일기
  exchanges → _embedded.exchanges[i] → self
    today  → 오늘 두 사람의 일기 (_embedded['my-diary'] / _embedded['partner-diary'])
    write  (POST {body}) → 내 일기        ← 오늘 안 썼을 때만
  그 날(오늘) → record (POST {durationMs, recordedAt, contentType}) → 영상 { upload }   ← 내 일기를 안 써도 된다
         → upload (PUT, 본문 = 파일 바이트, Content-Type = upload.type) → 영상 { content }
  상대 일기 → video → content (GET, 바이트)

달력
  calendar {?month=YYYY-MM} → _embedded.days[i] { date, state: both|one }
    └ _embedded.exchanges[j] → day → 그 날 상대가 보낸 일기 (_embedded['partner-diary'])

```

서버의 e2e 테스트(`server/test/*.e2e-spec.ts`)가 이 흐름을 그대로 따라간다. 테스트 클라이언트(`server/test/support/app.ts` 의 `Client.follow`)는
URL 을 만들지 않고 rel 이름으로만 움직인다 — 앱도 같은 방식으로 만들면 된다.

## 자원과 rel

### 진입점 `GET /api`

| rel | 언제 | 메서드 · 본문 → 응답 |
|---|---|---|
| `self` | 항상 | |
| `kakao-login` | 로그인 전 | POST `{ accessToken: 카카오 SDK 의 액세스 토큰 }` → 200 토큰. 우리 앱 것이 아니거나 틀린 토큰 401, 카카오 장애 502, 서버 설정 없음 503 |
| `me` · `exchanges` · `calendar` · `invitations` · `settings` · `notifications` | 로그인 후 | GET |

속성: `name`, `signedIn`.

### 토큰 (`kakao-login` 응답)

속성 `tokenType: "Bearer"`, `accessToken`, `expiresIn`(초, 기본 30일), `isNewUser`(이번에 처음 가입). rel `root`(진입점), `me`.
처음 가입하면 이름은 카카오 닉네임(없으면 '카카오 사용자')이고, 그 뒤 로그인에서는 바꾸지 않는다 — 이름은 설정에서 바꾼다.

### 내 정보 `me`

속성 `id, email, name, role, createdAt`. `email` 은 카카오가 검증된 이메일을 줄 때만 있고 아니면 `null`.
rel `self, root, exchanges, calendar, invitations, settings, notifications, logout`(POST → 204, 모든 기기의 토큰을 끊는다).

### 교환 목록 `exchanges`

속성 `total`(전체 개수). `_embedded.exchanges` = 교환들, 최근에 일기가 오간 순 (DM 목록). rel `self`, `invitations`.

### 교환 (상대 한 명과의 1:1)

| 속성 | 뜻 |
|---|---|
| `partner` | `{ id, name }` |
| `today` | `{ date, mineSent, partnerSent }` — 오늘 내가 / 상대가 보냈는지 |
| `status` · `statusLabel` | 오늘 둘 다 보냈으면 `"completed"` · `"교환 완료"`, 아니면 `null` (칩은 이것 하나) |
| `lastDiaryAt` · `createdAt` | 정렬·표시용 |

| rel | 언제 |
|---|---|
| `self` · `today` | 항상 |
| `day` (templated `{date}`) | 항상. `date` = `YYYY-MM-DD` |
| `calendar` (templated `{?month}`) | 항상. 이 교환만의 달력 |
| `write` | **오늘 내 일기가 없을 때만.** POST `{ body }` → 201 일기. 같은 날 또 쓰면 409 |

### 그 날 `day` (한 교환의 하루)

속성 `date, isToday, exchangeId, partner, mineSent, partnerSent`.
`_embedded['my-diary']` = 내 일기, `_embedded['partner-diary']` = 상대 일기 — **보낸 쪽만 들어 있다.**
`_embedded['my-video']` = 내 영상, `_embedded['partner-video']` = 상대 영상 — **일기와 따로, 찍은 쪽만 들어 있다.** 일기 없이 영상만 있는 날도 있으니 앱은 일기 칸과 영상 칸을 따로 그린다.
`mineSent`·`partnerSent`(그리고 달력 도장·교환 완료)는 **일기 기준**이다. 영상만 있는 날은 보낸 것으로 치지 않는다.

| rel | 언제 |
|---|---|
| `self` · `exchange` | 항상 |
| `prev` | 전날이 범위(1900~2999년) 안일 때 |
| `next` | 그 날이 오늘보다 앞이고 범위 안일 때 |
| `my-diary` | 내가 그 날 보냈을 때 |
| `partner-diary` | **상대가 그 날 보냈을 때만** |
| `my-video` · `partner-video` | 그 사람이 그 날 영상을 붙였을 때 (일기와 상관없음) |
| `write` | 그 날이 오늘이고 내가 아직 일기를 안 보냈을 때 |
| `record` | **그 날이 오늘이고 내 영상이 없을 때** — 내 일기를 썼는지와 상관없다. POST `{ durationMs(≤5000), recordedAt(ISO 8601), contentType(video/mp4·video/quicktime·video/webm) }` → 201 영상. 오늘이 아니면 403, 이미 있으면 409 |

### 일기

속성 `id, date, body, lines, isMine, author{id,name}, createdAt, updatedAt`. 그 날 작성자의 영상이 있으면 `_embedded.video` (일기보다 먼저 찍었을 수도 있다).
본문 규칙: 비어 있으면 안 되고, **17줄까지**(줄바꿈으로 센다), 1000자까지. 화면은 17줄 한 장, 스크롤하지 않는다.

| rel | 언제 |
|---|---|
| `self` · `exchange` · `day` | 항상 |
| `edit` | 내 일기이고 그 날이 오늘일 때. PATCH `{ body }` → 200 |
| `record` | 내 일기이고, 그 날이 오늘이고, 그 날 내 영상이 없을 때. 그 날 자원의 `record` 와 같은 곳(그 날 내 영상 자리) |
| `video` | 영상이 있을 때 |

### 영상

영상은 **교환·작성자·날짜마다 하나**이고 일기와 따로 있을 수 있다. 그 날 그 사람의 일기가 생기면 그 일기의 영상으로도 보인다.
속성 `id, date, isMine, status(awaiting_upload|uploading|ready), durationMs, recordedAt, time, contentType, size`. `uploading` 은 누군가 올리는 중(그동안 `upload` 없음)이고, 실패하면 `awaiting_upload` 로 돌아간다.
`time` 은 촬영(없으면 첨부) 시각을 앱 시간대로 바꾼 `HH:mm` — 그대로 화면에 쓴다. **영상이 없으면 클라이언트가 `00:00` 을 표시한다.**

| rel | 언제 |
|---|---|
| `self` · `day` | 항상 |
| `diary` | 그 날 작성자의 일기가 있을 때만 |
| `upload` (`type` 있음) | 내 영상이고 아직 안 올렸을 때. PUT, **본문 = 파일 바이트 그대로**(multipart 아님), `Content-Type` = `upload.type`, 30MB 까지 → 200 영상. 크면 413 (영상은 그대로 `awaiting_upload` 라 같은 `upload` 로 다시 올린다). 두 번 올리면 먼저 끝난 쪽이 이기고 다른 쪽은 409 |
| `content` (`type` 있음) | 올린 뒤. GET → 영상 바이트 (교환의 두 사람 모두). Bearer 헤더 필요. `Range: bytes=시작-끝` 을 받는다 → 206 + `Content-Range` (iOS AVPlayer 가 이렇게 읽는다), 범위 밖은 416 |
| `remove` | 내 영상일 때. DELETE → 204. 오늘이면 그 날에 `record` 가 다시 생긴다 |

5초 제한은 `record` 때 보낸 `durationMs` 로 검사한다 (서버는 영상을 디코드하지 않는다). 저장은 로컬 디스크 어댑터(`src/videos/video-storage.ts`)이고, 다른 저장소로 바꿔 끼울 수 있다.

### 달력 `calendar` (탭) · 교환의 `calendar`

`{?month}` 를 비우면 이번 달. 속성 `month: "YYYY-MM"`. rel `self, prev, next` (+ 교환 달력은 `exchange`).
`_embedded.days` = **일기가 하나라도 오간 날만**, 날짜 순:

| 속성 | 뜻 |
|---|---|
| `date` | `YYYY-MM-DD` |
| `state` | `both` = 둘 다 보낸 날 → **초록(green)**, `one` = 한쪽만 → **노랑(sunlight)**. 아무도 안 보낸 날은 목록에 없다 → 표시 없음 |

각 날의 `_embedded.exchanges` = 그 날 일기가 오간 교환들: `{ exchangeId, partner, mineSent, partnerSent, state }`, rel `day`(그 날 → 상대가 보낸 것은 `_embedded['partner-diary']`), `exchange`.
교환이 여럿이면 그 날 어느 교환에서든 둘 다 보냈으면 날 전체가 `both`.

### 초대장 `invitations`

목록: 속성 `total`(전체 개수), `_embedded.invitations` = 내가 보낸 초대장(최근 50개). rel `self`, `create`(POST, 본문 없음 → 201 초대장).

초대장: 속성 `code, title("일기 교환 초대장"), status(pending|accepted|declined|cancelled), inviter{id,name}, createdAt, respondedAt`.

| 보는 사람 | status | rel |
|---|---|---|
| 보낸 사람 | pending | `self, share, cancel` |
| 로그인한 다른 사람 | pending | `self, accept, decline` |
| 로그인 안 한 사람 | pending | `self, kakao-login` |
| 보낸 사람 · 수락한 사람 | accepted | `self, exchange` |
| 그 밖 | 끝남 | `self` |

- `share.href` 는 **절대 주소**이고 그 자체가 이 초대장 자원이다. 앱은 이 링크로 열리면 그대로 GET 한다.
- `accept` · `decline` · `cancel` 은 POST, 본문 없음 → 200 초대장. 끝난 초대장에 다시 하면 409.
- 수락하면 두 사람 사이에 교환이 생긴다 (이미 있으면 그것).

### 설정 `settings`

속성 `name, email, notifications, notificationTitles`. `notifications` 는 `{ "<알림 종류>": true|false }` 이고 **지금 보내는 종류만** 들어 있다.
rel `self, me, update`(PATCH `{ name?, notifications?: { "<종류>": bool } }` → 200 설정, 모르는 키는 400), `delete-account`(DELETE → 204, 되돌릴 수 없음. 그 뒤 토큰은 401).

### 알림 `notifications`

속성 `total`(전체 개수). `_embedded.notifications` = `{ id, type, message, createdAt }`(최근 50개), rel `target`(눌렀을 때 갈 자원).
알림은 서버에 쌓이기만 한다 (푸시 발송은 아직 없음). 종류:

| type | 언제 쌓이나 |
|---|---|
| `partner-diary` | 상대가 일기를 보냈을 때 (target: 그 날) |
| `invitation-accepted` | 내 초대를 상대가 수락했을 때 (target: 교환) |
| `invitation-declined` | 내 초대를 상대가 거절했을 때 (target: 초대장) |

지금 보내지 않는 종류, 받는 사람이 설정에서 끈 종류는 쌓이지 않는다.

## rel 한눈에

| rel | 뜻 | 메서드 |
|---|---|---|
| `self` | 이 자원 | GET |
| `root` | 진입점 | GET |
| `kakao-login` | 카카오로 시작하기 (유일한 로그인, 처음이면 가입) | POST |
| `me` · `settings` · `notifications` | 내 정보 · 설정 · 알림 | GET |
| `exchanges` · `exchange` | 교환 목록 · 교환 | GET |
| `calendar` | 달력 (templated `{?month}`) | GET |
| `today` · `day` | 오늘 · 그 날 (templated `{date}`) | GET |
| `prev` · `next` | 앞 · 뒤 (날, 달). 범위 끝에서는 없다 | GET |
| `my-diary` · `partner-diary` | 그 날 내 일기 · 상대 일기 | GET |
| `logout` | 로그아웃 — 지금까지 받은 토큰을 모두 끊는다 (me) | POST → 204 |
| `delete-account` | 탈퇴 — 내 계정과 교환·일기·영상을 모두 지운다 (settings) | DELETE → 204 |
| `write` | 오늘 일기 보내기 | POST |
| `edit` | 오늘 일기 고치기 | PATCH |
| `diary` · `video` | 일기 · 영상 | GET |
| `record` | 그 날(오늘) 내 영상 자리 만들기 — 일기와 상관없음 (day, 내 일기) | POST |
| `my-video` · `partner-video` | 그 날 내 영상 · 상대 영상 (day) | GET |
| `upload` | 영상 바이트 올리기 | PUT |
| `content` | 영상 바이트 받기 | GET |
| `remove` | 영상 지우기 | DELETE |
| `invitations` | 초대장 목록 | GET |
| `create` | 초대장 만들기 | POST |
| `share` | 상대에게 보낼 링크 (절대 주소) | GET |
| `accept` · `decline` · `cancel` | 수락 · 거절 · 거둬들이기 | POST |
| `target` | 알림이 가리키는 곳 | GET |


## 바뀐 것

| 언제 | 무엇 | 프론트 영향 |
|---|---|---|
| 카카오 | **`login`·`signup` 이 없어지고 `kakao-login` 하나.** 진입점(로그인 전)과 초대장(로그인 전)에 있다. 본문은 `{ accessToken: 카카오 SDK 토큰 }`, 응답에 `isNewUser` | 모바일: 온보딩 화면 하나 + 카카오 SDK. 이메일·비밀번호 화면 없음 |
| 카카오 | `email` 이 `null` 일 수 있다 (me, settings) | 이메일을 필수로 보여 주지 않기 |
| 하드닝 | `kakao-login` 에 429 + `Retry-After` (IP 분당 60회) | 429 이면 "잠시 뒤 다시" 안내 |
| 출시 전 | **이름 정리**: 교환 `today.mine`·`today.partner` → `today.mineSent`·`today.partnerSent`, 일기 `mine` → `isMine`, 그 날의 rel·embed `mine`·`partner` → `my-diary`·`partner-diary`, 달력 칸 `mine` → `mineSent`, 목록 `count` → `total`(전체 개수) | 타입·키 이름 바꾸기 |
| 출시 전 | 새 rel `logout`(me, POST → 204) · `delete-account`(settings, DELETE → 204). 그 뒤 예전 토큰은 401 | 설정 탭에 로그아웃·탈퇴 |
| 출시 전 | 영상 `status` 에 `uploading` (올리는 중엔 `upload` 없음). 영상 붙이기·올리기는 사용자마다 10분에 20번 (넘으면 429) | 올리는 중 표시 |
| 출시 전 | 달은 1900-01 ~ 2999-12, 범위 끝에서는 `prev`/`next` 없음 | — |
| 영상 분리 | **영상은 일기와 따로**: 그 날 자원에 `record`(오늘이고 내 영상이 없을 때, 일기와 상관없음), `my-video`·`partner-video` 링크와 `_embedded['my-video']`·`_embedded['partner-video']`. 영상 주소는 `POST …/days/{date}/video` (예전 `POST /api/diaries/{id}/video` 는 없어졌다 — 링크로만 쓰면 영향 없음) | 그 날 화면은 일기 칸·영상 칸을 따로 그린다. 영상 촬영 버튼은 day 의 `record` 로 |
| 영상 분리 | 영상에 `date`·`isMine`, 링크 `day`(항상), `diary`(그 날 그 사람의 일기가 있을 때만) | `diary` 링크가 없을 수 있다 |
| 영상 분리 | 일기의 `record` 는 오늘 일기에만 (예전엔 지난 일기에도) | — |
| 하드닝 | 영상 `content` 가 `Range` 를 받는다 (206 · 416, `Accept-Ranges: bytes`) | 모바일: 플레이어에 Bearer 헤더만 주면 됨 |
| 하드닝 | 영상 `upload` 가 크면 연결을 끊지 않고 413, 동시에 두 번 올리면 409 | 413·409 를 네트워크 오류와 구분해 안내 |

rel 이름과 응답 모양(속성·`_links`·`_embedded`)은 바뀌지 않았다.

## 화면별 예시

### 교환 목록 (교환 탭)

`examples/exchanges.json` — 오늘 둘 다 보낸 교환은 status completed / 교환 완료

```json
{
  "total": 1,
  "_links": {
    "self": {
      "href": "/api/exchanges",
      "title": "내 일기 교환 목록"
    },
    "invitations": {
      "href": "/api/invitations",
      "title": "새 상대는 초대장으로"
    }
  },
  "_embedded": {
    "exchanges": [
      {
        "id": "bcf5f033-4a75-46f7-8baa-fa747949d033",
        "partner": {
          "id": "5782cbb4-e729-41f8-9837-ff8420d85cf9",
          "name": "보미"
        },
        "createdAt": "2026-11-29T13:37:15.521Z",
        "lastDiaryAt": "2026-11-29T13:37:15.616Z",
        "today": {
          "date": "2026-11-28",
          "mineSent": true,
          "partnerSent": true
        },
        "status": "completed",
        "statusLabel": "교환 완료",
        "_links": {
          "self": {
            "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033",
            "title": "보미님과의 일기 교환"
          },
          "today": {
            "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-28",
            "title": "오늘 두 사람의 일기"
          },
          "day": {
            "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/{date}",
            "title": "그 날 두 사람의 일기 (date=YYYY-MM-DD)",
            "templated": true
          },
          "calendar": {
            "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/calendar{?month}",
            "title": "이 교환의 달력 (month=YYYY-MM, 없으면 이번 달)",
            "templated": true
          }
        }
      }
    ]
  }
}
```

### 교환 하나 — 오늘 아직 안 씀

`examples/exchange.write-available.json` — `write` 가 있다

```json
{
  "id": "bcf5f033-4a75-46f7-8baa-fa747949d033",
  "partner": {
    "id": "5782cbb4-e729-41f8-9837-ff8420d85cf9",
    "name": "보미"
  },
  "createdAt": "2026-11-29T13:37:15.521Z",
  "lastDiaryAt": null,
  "today": {
    "date": "2026-11-28",
    "mineSent": false,
    "partnerSent": false
  },
  "status": null,
  "statusLabel": null,
  "_links": {
    "self": {
      "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033",
      "title": "보미님과의 일기 교환"
    },
    "today": {
      "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-28",
      "title": "오늘 두 사람의 일기"
    },
    "day": {
      "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/{date}",
      "title": "그 날 두 사람의 일기 (date=YYYY-MM-DD)",
      "templated": true
    },
    "calendar": {
      "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/calendar{?month}",
      "title": "이 교환의 달력 (month=YYYY-MM, 없으면 이번 달)",
      "templated": true
    },
    "write": {
      "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/diaries",
      "method": "POST",
      "title": "오늘 일기 보내기"
    }
  }
}
```

### 일기 읽기 — 그 날 두 사람

`examples/day.both-sent.json` — 교환의 `today` 또는 달력의 `day`. 일기와 영상이 따로 들어 있다

```json
{
  "date": "2026-11-28",
  "isToday": true,
  "exchangeId": "bcf5f033-4a75-46f7-8baa-fa747949d033",
  "partner": {
    "id": "ecd88543-701d-411d-852a-caf358b8f4b3",
    "name": "아리"
  },
  "mineSent": true,
  "partnerSent": true,
  "_links": {
    "self": {
      "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-28",
      "title": "2026-11-28 두 사람의 일기"
    },
    "exchange": {
      "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033",
      "title": "교환"
    },
    "prev": {
      "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-27",
      "title": "전날"
    },
    "my-diary": {
      "href": "/api/diaries/b5cf4f98-7247-4295-9d44-0ddaa5b2ca6b",
      "title": "내 일기"
    },
    "partner-diary": {
      "href": "/api/diaries/00ae2105-c17c-4036-b71f-263afb5d13fa",
      "title": "아리님이 보낸 일기"
    },
    "my-video": {
      "href": "/api/videos/14689917-e439-4b8f-a4cb-9edea8fc1cc6",
      "title": "내 영상"
    },
    "partner-video": {
      "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
      "title": "아리님의 영상"
    }
  },
  "_embedded": {
    "my-diary": {
      "id": "b5cf4f98-7247-4295-9d44-0ddaa5b2ca6b",
      "date": "2026-11-28",
      "body": "보미의 하루.",
      "lines": 1,
      "isMine": true,
      "author": {
        "id": "5782cbb4-e729-41f8-9837-ff8420d85cf9",
        "name": "보미"
      },
      "createdAt": "2026-11-29T13:37:15.616Z",
      "updatedAt": "2026-11-29T13:37:15.616Z",
      "_links": {
        "self": {
          "href": "/api/diaries/b5cf4f98-7247-4295-9d44-0ddaa5b2ca6b",
          "title": "보미님의 2026-11-28 일기"
        },
        "exchange": {
          "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033",
          "title": "교환"
        },
        "day": {
          "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-28",
          "title": "그 날 두 사람의 일기"
        },
        "edit": {
          "href": "/api/diaries/b5cf4f98-7247-4295-9d44-0ddaa5b2ca6b",
          "method": "PATCH",
          "title": "오늘 일기 고치기"
        },
        "video": {
          "href": "/api/videos/14689917-e439-4b8f-a4cb-9edea8fc1cc6",
          "title": "영상"
        }
      },
      "_embedded": {
        "video": {
          "id": "14689917-e439-4b8f-a4cb-9edea8fc1cc6",
          "date": "2026-11-28",
          "isMine": true,
          "status": "ready",
          "durationMs": 3200,
          "recordedAt": "2026-11-28T06:10:00.000Z",
          "time": "15:10",
          "contentType": "video/mp4",
          "size": 4,
          "_links": {
            "self": {
              "href": "/api/videos/14689917-e439-4b8f-a4cb-9edea8fc1cc6",
              "title": "영상"
            },
            "day": {
              "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-28",
              "title": "그 날 두 사람의 일기·영상"
            },
            "diary": {
              "href": "/api/diaries/b5cf4f98-7247-4295-9d44-0ddaa5b2ca6b",
              "title": "같은 날 이 사람의 일기"
            },
            "content": {
              "href": "/api/videos/14689917-e439-4b8f-a4cb-9edea8fc1cc6/content",
              "title": "영상 재생",
              "type": "video/mp4"
            },
            "remove": {
              "href": "/api/videos/14689917-e439-4b8f-a4cb-9edea8fc1cc6",
              "method": "DELETE",
              "title": "영상 지우기"
            }
          }
        }
      }
    },
    "partner-diary": {
      "id": "00ae2105-c17c-4036-b71f-263afb5d13fa",
      "date": "2026-11-28",
      "body": "오늘은 비가 왔다.\n우산을 두고 나왔다.\n그래도 좋았다.",
      "lines": 3,
      "isMine": false,
      "author": {
        "id": "ecd88543-701d-411d-852a-caf358b8f4b3",
        "name": "아리"
      },
      "createdAt": "2026-11-29T13:37:15.545Z",
      "updatedAt": "2026-11-29T13:37:15.545Z",
      "_links": {
        "self": {
          "href": "/api/diaries/00ae2105-c17c-4036-b71f-263afb5d13fa",
          "title": "아리님의 2026-11-28 일기"
        },
        "exchange": {
          "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033",
          "title": "교환"
        },
        "day": {
          "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-28",
          "title": "그 날 두 사람의 일기"
        },
        "video": {
          "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
          "title": "영상"
        }
      },
      "_embedded": {
        "video": {
          "id": "224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
          "date": "2026-11-28",
          "isMine": false,
          "status": "ready",
          "durationMs": 4800,
          "recordedAt": "2026-11-28T05:07:00.000Z",
          "time": "14:07",
          "contentType": "video/mp4",
          "size": 4,
          "_links": {
            "self": {
              "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
              "title": "영상"
            },
            "day": {
              "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-28",
              "title": "그 날 두 사람의 일기·영상"
            },
            "diary": {
              "href": "/api/diaries/00ae2105-c17c-4036-b71f-263afb5d13fa",
              "title": "같은 날 이 사람의 일기"
            },
            "content": {
              "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51/content",
              "title": "영상 재생",
              "type": "video/mp4"
            }
          }
        }
      }
    },
    "my-video": {
      "id": "14689917-e439-4b8f-a4cb-9edea8fc1cc6",
      "date": "2026-11-28",
      "isMine": true,
      "status": "ready",
      "durationMs": 3200,
      "recordedAt": "2026-11-28T06:10:00.000Z",
      "time": "15:10",
      "contentType": "video/mp4",
      "size": 4,
      "_links": {
        "self": {
          "href": "/api/videos/14689917-e439-4b8f-a4cb-9edea8fc1cc6",
          "title": "영상"
        },
        "day": {
          "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-28",
          "title": "그 날 두 사람의 일기·영상"
        },
        "diary": {
          "href": "/api/diaries/b5cf4f98-7247-4295-9d44-0ddaa5b2ca6b",
          "title": "같은 날 이 사람의 일기"
        },
        "content": {
          "href": "/api/videos/14689917-e439-4b8f-a4cb-9edea8fc1cc6/content",
          "title": "영상 재생",
          "type": "video/mp4"
        },
        "remove": {
          "href": "/api/videos/14689917-e439-4b8f-a4cb-9edea8fc1cc6",
          "method": "DELETE",
          "title": "영상 지우기"
        }
      }
    },
    "partner-video": {
      "id": "224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
      "date": "2026-11-28",
      "isMine": false,
      "status": "ready",
      "durationMs": 4800,
      "recordedAt": "2026-11-28T05:07:00.000Z",
      "time": "14:07",
      "contentType": "video/mp4",
      "size": 4,
      "_links": {
        "self": {
          "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
          "title": "영상"
        },
        "day": {
          "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-28",
          "title": "그 날 두 사람의 일기·영상"
        },
        "diary": {
          "href": "/api/diaries/00ae2105-c17c-4036-b71f-263afb5d13fa",
          "title": "같은 날 이 사람의 일기"
        },
        "content": {
          "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51/content",
          "title": "영상 재생",
          "type": "video/mp4"
        }
      }
    }
  }
}
```

### 일기 읽기 — 상대가 아직 안 보냄

`examples/day.partner-not-sent.json` — `partner-diary` 링크와 embed 가 없다. 내 영상이 없으면 `record`

```json
{
  "date": "2026-11-28",
  "isToday": true,
  "exchangeId": "bcf5f033-4a75-46f7-8baa-fa747949d033",
  "partner": {
    "id": "5782cbb4-e729-41f8-9837-ff8420d85cf9",
    "name": "보미"
  },
  "mineSent": true,
  "partnerSent": false,
  "_links": {
    "self": {
      "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-28",
      "title": "2026-11-28 두 사람의 일기"
    },
    "exchange": {
      "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033",
      "title": "교환"
    },
    "prev": {
      "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-27",
      "title": "전날"
    },
    "my-diary": {
      "href": "/api/diaries/00ae2105-c17c-4036-b71f-263afb5d13fa",
      "title": "내 일기"
    },
    "my-video": {
      "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
      "title": "내 영상"
    }
  },
  "_embedded": {
    "my-diary": {
      "id": "00ae2105-c17c-4036-b71f-263afb5d13fa",
      "date": "2026-11-28",
      "body": "오늘은 비가 왔다.\n우산을 두고 나왔다.\n그래도 좋았다.",
      "lines": 3,
      "isMine": true,
      "author": {
        "id": "ecd88543-701d-411d-852a-caf358b8f4b3",
        "name": "아리"
      },
      "createdAt": "2026-11-29T13:37:15.545Z",
      "updatedAt": "2026-11-29T13:37:15.545Z",
      "_links": {
        "self": {
          "href": "/api/diaries/00ae2105-c17c-4036-b71f-263afb5d13fa",
          "title": "아리님의 2026-11-28 일기"
        },
        "exchange": {
          "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033",
          "title": "교환"
        },
        "day": {
          "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-28",
          "title": "그 날 두 사람의 일기"
        },
        "edit": {
          "href": "/api/diaries/00ae2105-c17c-4036-b71f-263afb5d13fa",
          "method": "PATCH",
          "title": "오늘 일기 고치기"
        },
        "video": {
          "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
          "title": "영상"
        }
      },
      "_embedded": {
        "video": {
          "id": "224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
          "date": "2026-11-28",
          "isMine": true,
          "status": "ready",
          "durationMs": 4800,
          "recordedAt": "2026-11-28T05:07:00.000Z",
          "time": "14:07",
          "contentType": "video/mp4",
          "size": 4,
          "_links": {
            "self": {
              "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
              "title": "영상"
            },
            "day": {
              "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-28",
              "title": "그 날 두 사람의 일기·영상"
            },
            "diary": {
              "href": "/api/diaries/00ae2105-c17c-4036-b71f-263afb5d13fa",
              "title": "같은 날 이 사람의 일기"
            },
            "content": {
              "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51/content",
              "title": "영상 재생",
              "type": "video/mp4"
            },
            "remove": {
              "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
              "method": "DELETE",
              "title": "영상 지우기"
            }
          }
        }
      }
    },
    "my-video": {
      "id": "224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
      "date": "2026-11-28",
      "isMine": true,
      "status": "ready",
      "durationMs": 4800,
      "recordedAt": "2026-11-28T05:07:00.000Z",
      "time": "14:07",
      "contentType": "video/mp4",
      "size": 4,
      "_links": {
        "self": {
          "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
          "title": "영상"
        },
        "day": {
          "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-28",
          "title": "그 날 두 사람의 일기·영상"
        },
        "diary": {
          "href": "/api/diaries/00ae2105-c17c-4036-b71f-263afb5d13fa",
          "title": "같은 날 이 사람의 일기"
        },
        "content": {
          "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51/content",
          "title": "영상 재생",
          "type": "video/mp4"
        },
        "remove": {
          "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
          "method": "DELETE",
          "title": "영상 지우기"
        }
      }
    }
  }
}
```

### 그 날 — 내 일기 없이 영상만

`examples/day.video-only.json` — `my-video` 는 있고 `my-diary` 는 없다. `mineSent` 는 false, `write` 는 있다

```json
{
  "date": "2026-11-28",
  "isToday": true,
  "exchangeId": "bcf5f033-4a75-46f7-8baa-fa747949d033",
  "partner": {
    "id": "ecd88543-701d-411d-852a-caf358b8f4b3",
    "name": "아리"
  },
  "mineSent": false,
  "partnerSent": true,
  "_links": {
    "self": {
      "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-28",
      "title": "2026-11-28 두 사람의 일기"
    },
    "exchange": {
      "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033",
      "title": "교환"
    },
    "prev": {
      "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-27",
      "title": "전날"
    },
    "partner-diary": {
      "href": "/api/diaries/00ae2105-c17c-4036-b71f-263afb5d13fa",
      "title": "아리님이 보낸 일기"
    },
    "my-video": {
      "href": "/api/videos/14689917-e439-4b8f-a4cb-9edea8fc1cc6",
      "title": "내 영상"
    },
    "partner-video": {
      "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
      "title": "아리님의 영상"
    },
    "write": {
      "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/diaries",
      "method": "POST",
      "title": "오늘 일기 보내기"
    }
  },
  "_embedded": {
    "partner-diary": {
      "id": "00ae2105-c17c-4036-b71f-263afb5d13fa",
      "date": "2026-11-28",
      "body": "오늘은 비가 왔다.\n우산을 두고 나왔다.\n그래도 좋았다.",
      "lines": 3,
      "isMine": false,
      "author": {
        "id": "ecd88543-701d-411d-852a-caf358b8f4b3",
        "name": "아리"
      },
      "createdAt": "2026-11-29T13:37:15.545Z",
      "updatedAt": "2026-11-29T13:37:15.545Z",
      "_links": {
        "self": {
          "href": "/api/diaries/00ae2105-c17c-4036-b71f-263afb5d13fa",
          "title": "아리님의 2026-11-28 일기"
        },
        "exchange": {
          "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033",
          "title": "교환"
        },
        "day": {
          "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-28",
          "title": "그 날 두 사람의 일기"
        },
        "video": {
          "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
          "title": "영상"
        }
      },
      "_embedded": {
        "video": {
          "id": "224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
          "date": "2026-11-28",
          "isMine": false,
          "status": "ready",
          "durationMs": 4800,
          "recordedAt": "2026-11-28T05:07:00.000Z",
          "time": "14:07",
          "contentType": "video/mp4",
          "size": 4,
          "_links": {
            "self": {
              "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
              "title": "영상"
            },
            "day": {
              "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-28",
              "title": "그 날 두 사람의 일기·영상"
            },
            "diary": {
              "href": "/api/diaries/00ae2105-c17c-4036-b71f-263afb5d13fa",
              "title": "같은 날 이 사람의 일기"
            },
            "content": {
              "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51/content",
              "title": "영상 재생",
              "type": "video/mp4"
            }
          }
        }
      }
    },
    "my-video": {
      "id": "14689917-e439-4b8f-a4cb-9edea8fc1cc6",
      "date": "2026-11-28",
      "isMine": true,
      "status": "ready",
      "durationMs": 3200,
      "recordedAt": "2026-11-28T06:10:00.000Z",
      "time": "15:10",
      "contentType": "video/mp4",
      "size": 4,
      "_links": {
        "self": {
          "href": "/api/videos/14689917-e439-4b8f-a4cb-9edea8fc1cc6",
          "title": "영상"
        },
        "day": {
          "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-28",
          "title": "그 날 두 사람의 일기·영상"
        },
        "content": {
          "href": "/api/videos/14689917-e439-4b8f-a4cb-9edea8fc1cc6/content",
          "title": "영상 재생",
          "type": "video/mp4"
        },
        "remove": {
          "href": "/api/videos/14689917-e439-4b8f-a4cb-9edea8fc1cc6",
          "method": "DELETE",
          "title": "영상 지우기"
        }
      }
    },
    "partner-video": {
      "id": "224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
      "date": "2026-11-28",
      "isMine": false,
      "status": "ready",
      "durationMs": 4800,
      "recordedAt": "2026-11-28T05:07:00.000Z",
      "time": "14:07",
      "contentType": "video/mp4",
      "size": 4,
      "_links": {
        "self": {
          "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
          "title": "영상"
        },
        "day": {
          "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-28",
          "title": "그 날 두 사람의 일기·영상"
        },
        "diary": {
          "href": "/api/diaries/00ae2105-c17c-4036-b71f-263afb5d13fa",
          "title": "같은 날 이 사람의 일기"
        },
        "content": {
          "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51/content",
          "title": "영상 재생",
          "type": "video/mp4"
        }
      }
    }
  }
}
```

### 일기 — 내가 오늘 쓴 것

`examples/diary.mine-today.json` — `edit` · `record`(오늘이고 내 영상이 없을 때)

```json
{
  "id": "00ae2105-c17c-4036-b71f-263afb5d13fa",
  "date": "2026-11-28",
  "body": "오늘은 비가 왔다.\n우산을 두고 나왔다.\n그래도 좋았다.",
  "lines": 3,
  "isMine": true,
  "author": {
    "id": "ecd88543-701d-411d-852a-caf358b8f4b3",
    "name": "아리"
  },
  "createdAt": "2026-11-29T13:37:15.545Z",
  "updatedAt": "2026-11-29T13:37:15.545Z",
  "_links": {
    "self": {
      "href": "/api/diaries/00ae2105-c17c-4036-b71f-263afb5d13fa",
      "title": "아리님의 2026-11-28 일기"
    },
    "exchange": {
      "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033",
      "title": "교환"
    },
    "day": {
      "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-28",
      "title": "그 날 두 사람의 일기"
    },
    "edit": {
      "href": "/api/diaries/00ae2105-c17c-4036-b71f-263afb5d13fa",
      "method": "PATCH",
      "title": "오늘 일기 고치기"
    },
    "record": {
      "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-28/video",
      "method": "POST",
      "title": "5초 영상 붙이기"
    }
  }
}
```

### 일기 — 상대가 쓴 것

`examples/diary.partner.json` — 행동 링크 없음, `video`

```json
{
  "id": "00ae2105-c17c-4036-b71f-263afb5d13fa",
  "date": "2026-11-28",
  "body": "오늘은 비가 왔다.\n우산을 두고 나왔다.\n그래도 좋았다.",
  "lines": 3,
  "isMine": false,
  "author": {
    "id": "ecd88543-701d-411d-852a-caf358b8f4b3",
    "name": "아리"
  },
  "createdAt": "2026-11-29T13:37:15.545Z",
  "updatedAt": "2026-11-29T13:37:15.545Z",
  "_links": {
    "self": {
      "href": "/api/diaries/00ae2105-c17c-4036-b71f-263afb5d13fa",
      "title": "아리님의 2026-11-28 일기"
    },
    "exchange": {
      "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033",
      "title": "교환"
    },
    "day": {
      "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-28",
      "title": "그 날 두 사람의 일기"
    },
    "video": {
      "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
      "title": "영상"
    }
  },
  "_embedded": {
    "video": {
      "id": "224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
      "date": "2026-11-28",
      "isMine": false,
      "status": "ready",
      "durationMs": 4800,
      "recordedAt": "2026-11-28T05:07:00.000Z",
      "time": "14:07",
      "contentType": "video/mp4",
      "size": 4,
      "_links": {
        "self": {
          "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
          "title": "영상"
        },
        "day": {
          "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-28",
          "title": "그 날 두 사람의 일기·영상"
        },
        "diary": {
          "href": "/api/diaries/00ae2105-c17c-4036-b71f-263afb5d13fa",
          "title": "같은 날 이 사람의 일기"
        },
        "content": {
          "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51/content",
          "title": "영상 재생",
          "type": "video/mp4"
        }
      }
    }
  }
}
```

### 영상 — 올리기 전

`examples/video.awaiting-upload.json` — `upload` (PUT, type), `day`

```json
{
  "id": "224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
  "date": "2026-11-28",
  "isMine": true,
  "status": "awaiting_upload",
  "durationMs": 4800,
  "recordedAt": "2026-11-28T05:07:00.000Z",
  "time": "14:07",
  "contentType": "video/mp4",
  "size": null,
  "_links": {
    "self": {
      "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
      "title": "영상"
    },
    "day": {
      "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-28",
      "title": "그 날 두 사람의 일기·영상"
    },
    "diary": {
      "href": "/api/diaries/00ae2105-c17c-4036-b71f-263afb5d13fa",
      "title": "같은 날 이 사람의 일기"
    },
    "upload": {
      "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51/content",
      "method": "PUT",
      "title": "영상 바이트 올리기 (본문 = 파일 그대로)",
      "type": "video/mp4"
    },
    "remove": {
      "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
      "method": "DELETE",
      "title": "영상 지우기"
    }
  }
}
```

### 영상 — 올린 뒤

`examples/video.ready.json` — `content` · `remove`

```json
{
  "id": "224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
  "date": "2026-11-28",
  "isMine": true,
  "status": "ready",
  "durationMs": 4800,
  "recordedAt": "2026-11-28T05:07:00.000Z",
  "time": "14:07",
  "contentType": "video/mp4",
  "size": 4,
  "_links": {
    "self": {
      "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
      "title": "영상"
    },
    "day": {
      "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-28",
      "title": "그 날 두 사람의 일기·영상"
    },
    "diary": {
      "href": "/api/diaries/00ae2105-c17c-4036-b71f-263afb5d13fa",
      "title": "같은 날 이 사람의 일기"
    },
    "content": {
      "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51/content",
      "title": "영상 재생",
      "type": "video/mp4"
    },
    "remove": {
      "href": "/api/videos/224f4f22-e7bf-4032-97cd-2bf6f4e42a51",
      "method": "DELETE",
      "title": "영상 지우기"
    }
  }
}
```

### 달력

`examples/calendar.json` — 둘 다 보낸 날 both, 한쪽만 one (일기 기준)

```json
{
  "month": "2026-11",
  "_links": {
    "self": {
      "href": "/api/calendar?month=2026-11",
      "title": "2026-11 달력"
    },
    "prev": {
      "href": "/api/calendar?month=2026-10",
      "title": "지난달"
    },
    "next": {
      "href": "/api/calendar?month=2026-12",
      "title": "다음 달"
    }
  },
  "_embedded": {
    "days": [
      {
        "date": "2026-11-28",
        "state": "both",
        "_links": {},
        "_embedded": {
          "exchanges": [
            {
              "exchangeId": "bcf5f033-4a75-46f7-8baa-fa747949d033",
              "partner": {
                "id": "ecd88543-701d-411d-852a-caf358b8f4b3",
                "name": "아리"
              },
              "mineSent": true,
              "partnerSent": true,
              "state": "both",
              "_links": {
                "day": {
                  "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-28",
                  "title": "2026-11-28 아리님과의 일기"
                },
                "exchange": {
                  "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033",
                  "title": "교환"
                }
              }
            }
          ]
        }
      },
      {
        "date": "2026-11-29",
        "state": "one",
        "_links": {},
        "_embedded": {
          "exchanges": [
            {
              "exchangeId": "bcf5f033-4a75-46f7-8baa-fa747949d033",
              "partner": {
                "id": "ecd88543-701d-411d-852a-caf358b8f4b3",
                "name": "아리"
              },
              "mineSent": false,
              "partnerSent": true,
              "state": "one",
              "_links": {
                "day": {
                  "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-29",
                  "title": "2026-11-29 아리님과의 일기"
                },
                "exchange": {
                  "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033",
                  "title": "교환"
                }
              }
            }
          ]
        }
      }
    ]
  }
}
```

### 초대장 — 보낸 사람

`examples/invitation.inviter-pending.json` — `share` · `cancel`

```json
{
  "code": "JK_VMEQOqUsQhbfMg3pT-nVh",
  "title": "일기 교환 초대장",
  "status": "pending",
  "inviter": {
    "id": "ecd88543-701d-411d-852a-caf358b8f4b3",
    "name": "아리"
  },
  "createdAt": "2026-11-29T13:37:15.503Z",
  "respondedAt": null,
  "_links": {
    "self": {
      "href": "/api/invitations/JK_VMEQOqUsQhbfMg3pT-nVh",
      "title": "아리님의 일기 교환 초대장"
    },
    "share": {
      "href": "https://diary.example.com/api/invitations/JK_VMEQOqUsQhbfMg3pT-nVh",
      "title": "상대에게 보낼 초대장 링크"
    },
    "cancel": {
      "href": "/api/invitations/JK_VMEQOqUsQhbfMg3pT-nVh/cancel",
      "method": "POST",
      "title": "초대 거둬들이기"
    }
  }
}
```

### 초대장 — 로그인 안 한 받는 사람

`examples/invitation.guest-pending.json` — `kakao-login`

```json
{
  "code": "JK_VMEQOqUsQhbfMg3pT-nVh",
  "title": "일기 교환 초대장",
  "status": "pending",
  "inviter": {
    "id": "ecd88543-701d-411d-852a-caf358b8f4b3",
    "name": "아리"
  },
  "createdAt": "2026-11-29T13:37:15.503Z",
  "respondedAt": null,
  "_links": {
    "self": {
      "href": "/api/invitations/JK_VMEQOqUsQhbfMg3pT-nVh",
      "title": "아리님의 일기 교환 초대장"
    },
    "kakao-login": {
      "href": "/api/auth/kakao",
      "method": "POST",
      "title": "카카오로 시작하고 이 링크를 다시 열기"
    }
  }
}
```

### 초대장 — 로그인한 받는 사람

`examples/invitation.invitee-pending.json` — `accept` · `decline`

```json
{
  "code": "JK_VMEQOqUsQhbfMg3pT-nVh",
  "title": "일기 교환 초대장",
  "status": "pending",
  "inviter": {
    "id": "ecd88543-701d-411d-852a-caf358b8f4b3",
    "name": "아리"
  },
  "createdAt": "2026-11-29T13:37:15.503Z",
  "respondedAt": null,
  "_links": {
    "self": {
      "href": "/api/invitations/JK_VMEQOqUsQhbfMg3pT-nVh",
      "title": "아리님의 일기 교환 초대장"
    },
    "accept": {
      "href": "/api/invitations/JK_VMEQOqUsQhbfMg3pT-nVh/accept",
      "method": "POST",
      "title": "초대 수락하고 일기 교환 시작"
    },
    "decline": {
      "href": "/api/invitations/JK_VMEQOqUsQhbfMg3pT-nVh/decline",
      "method": "POST",
      "title": "초대 거절"
    }
  }
}
```

### 초대장 — 수락한 뒤

`examples/invitation.accepted.json` — `exchange`

```json
{
  "code": "JK_VMEQOqUsQhbfMg3pT-nVh",
  "title": "일기 교환 초대장",
  "status": "accepted",
  "inviter": {
    "id": "ecd88543-701d-411d-852a-caf358b8f4b3",
    "name": "아리"
  },
  "createdAt": "2026-11-29T13:37:15.503Z",
  "respondedAt": "2026-11-28T03:00:00.000Z",
  "_links": {
    "self": {
      "href": "/api/invitations/JK_VMEQOqUsQhbfMg3pT-nVh",
      "title": "아리님의 일기 교환 초대장"
    },
    "exchange": {
      "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033",
      "title": "시작된 일기 교환"
    }
  }
}
```

### 설정

`examples/settings.json` — `update` · `delete-account`

```json
{
  "name": "보미",
  "email": "bomi@kakao.example",
  "notifications": {
    "partner-diary": true,
    "invitation-accepted": true,
    "invitation-declined": true
  },
  "notificationTitles": {
    "partner-diary": "상대가 일기를 보냈을 때",
    "invitation-accepted": "내 초대를 상대가 수락했을 때",
    "invitation-declined": "내 초대를 상대가 거절했을 때"
  },
  "_links": {
    "self": {
      "href": "/api/settings",
      "title": "설정"
    },
    "me": {
      "href": "/api/me",
      "title": "내 정보"
    },
    "update": {
      "href": "/api/settings",
      "method": "PATCH",
      "title": "이름 · 알림 바꾸기"
    },
    "delete-account": {
      "href": "/api/me",
      "method": "DELETE",
      "title": "탈퇴 — 내 계정과 교환·일기·영상을 모두 지운다 (되돌릴 수 없음)"
    }
  }
}
```

### 알림

`examples/notifications.json` — `target`

```json
{
  "total": 2,
  "_links": {
    "self": {
      "href": "/api/notifications",
      "title": "내 알림 (최근 50개)"
    },
    "settings": {
      "href": "/api/settings",
      "title": "알림 설정"
    }
  },
  "_embedded": {
    "notifications": [
      {
        "id": "49d866cd-83f5-4858-9ac9-f56b26c5d303",
        "type": "partner-diary",
        "message": "보미님이 오늘 일기를 보냈어요",
        "createdAt": "2026-11-29T13:37:15.616Z",
        "_links": {
          "target": {
            "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033/days/2026-11-28",
            "title": "알림이 가리키는 곳"
          }
        }
      },
      {
        "id": "55df2a1a-96c9-460b-a0f3-9e00802d2a26",
        "type": "invitation-accepted",
        "message": "보미님이 일기 교환 초대를 수락했어요",
        "createdAt": "2026-11-29T13:37:15.524Z",
        "_links": {
          "target": {
            "href": "/api/exchanges/bcf5f033-4a75-46f7-8baa-fa747949d033",
            "title": "알림이 가리키는 곳"
          }
        }
      }
    ]
  }
}
```

### 진입점 — 로그인 전 (온보딩)

`examples/root.anonymous.json` — `kakao-login` 하나

```json
{
  "name": "일기 교환 API",
  "signedIn": false,
  "_links": {
    "self": {
      "href": "/api",
      "title": "진입점"
    },
    "kakao-login": {
      "href": "/api/auth/kakao",
      "method": "POST",
      "title": "카카오로 시작하기 — { accessToken: 카카오 SDK 의 액세스 토큰 } → accessToken (처음이면 가입)"
    }
  }
}
```

### 진입점 — 로그인 후

`examples/root.signed-in.json`

```json
{
  "name": "일기 교환 API",
  "signedIn": true,
  "_links": {
    "self": {
      "href": "/api",
      "title": "진입점"
    },
    "me": {
      "href": "/api/me",
      "title": "내 정보"
    },
    "exchanges": {
      "href": "/api/exchanges",
      "title": "교환 탭: 상대별 일기 교환 목록"
    },
    "calendar": {
      "href": "/api/calendar{?month}",
      "title": "달력 탭 (month=YYYY-MM, 없으면 이번 달)",
      "templated": true
    },
    "invitations": {
      "href": "/api/invitations",
      "title": "일기 교환 초대장"
    },
    "settings": {
      "href": "/api/settings",
      "title": "설정 탭"
    },
    "notifications": {
      "href": "/api/notifications",
      "title": "알림"
    }
  }
}
```

### 내 정보

`examples/me.json` — `logout`

```json
{
  "id": "ecd88543-701d-411d-852a-caf358b8f4b3",
  "email": null,
  "name": "아리",
  "role": "user",
  "createdAt": "2026-11-29T13:37:15.479Z",
  "_links": {
    "self": {
      "href": "/api/me",
      "title": "내 정보"
    },
    "root": {
      "href": "/api",
      "title": "진입점"
    },
    "exchanges": {
      "href": "/api/exchanges",
      "title": "교환 탭"
    },
    "calendar": {
      "href": "/api/calendar{?month}",
      "title": "달력 탭 (month=YYYY-MM, 없으면 이번 달)",
      "templated": true
    },
    "invitations": {
      "href": "/api/invitations",
      "title": "초대장"
    },
    "settings": {
      "href": "/api/settings",
      "title": "설정 탭"
    },
    "notifications": {
      "href": "/api/notifications",
      "title": "알림"
    },
    "logout": {
      "href": "/api/auth/logout",
      "method": "POST",
      "title": "로그아웃 (모든 기기의 토큰을 끊는다)"
    }
  }
}
```

### 카카오 로그인 응답

`examples/token.json` — `isNewUser`

```json
{
  "tokenType": "Bearer",
  "accessToken": "eyJhbGciOiJIUzI1NiJ9.example.signature",
  "expiresIn": 2592000,
  "isNewUser": true,
  "_links": {
    "root": {
      "href": "/api",
      "title": "진입점 — 이 토큰을 Authorization: Bearer 로 붙여 다시 부르세요"
    },
    "me": {
      "href": "/api/me",
      "title": "내 정보"
    }
  }
}
```

### 검증 오류 (18줄)

`examples/error.400.json` — `application/json`, HAL 아님

```json
{
  "message": [
    "body: 일기는 한 장에 17줄까지예요"
  ],
  "error": "Bad Request",
  "statusCode": 400
}
```
