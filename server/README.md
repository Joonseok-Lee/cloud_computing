# server — 일기 교환 API (HATEOAS · HAL)

NestJS 12 · Drizzle(Postgres) · `@nestjs/authentication`(Bearer JWT).
**API 명세서는 따로 없다.** 클라이언트는 진입점 `GET /api` 하나만 알고, 응답의 `_links` 만 따라간다.
이 문서는 그 링크들의 뜻(rel)과 "언제 링크가 있고 없는지"를 적은 것이다.

## 실행

```sh
npm ci
npm run start:dev            # DATABASE_URL 이 없으면 메모리 PGlite 로 뜬다 (Docker 필요 없음)
DATABASE_URL=pglite:./data/db npm run start:dev   # 껐다 켜도 남는 로컬 DB
npm run lint && npm test && npm run test:e2e && npm run build
```

| 환경 변수 | 뜻 | 기본 |
|---|---|---|
| `DATABASE_URL` | `postgres://…` · `memory:` · `pglite:<폴더>` | 개발: `memory:`, 운영: 필수 |
| `JWT_SECRET` | 토큰 서명 키, 32바이트 이상 | 개발: 고정 개발용 값, 운영: 필수 |
| `JWT_TTL` | 토큰 수명 (`30d`, `12h` …) | `30d` |
| `PUBLIC_URL` | 초대장 공유 링크의 앞부분 (`https://diary.example.com`) | 요청 Host |
| `KAKAO_APP_ID` | 카카오 디벨로퍼스 앱의 **앱 ID**(숫자). 앱이 보낸 카카오 토큰이 이 앱 것인지 확인한다. 없으면 `kakao-login` 이 503 | 없음 |
| `KAKAO_ADMIN_KEY` | 카카오 앱의 **Admin 키**. 카카오가 '연결 끊기' 콜백(`POST /api/auth/kakao/unlink`)을 부를 때 맞춰 본다. 콜백 URL 은 카카오 디벨로퍼스 → 카카오 로그인 → 연결 끊기 알림에 등록 | 없음 (콜백 401) |
| `KAKAO_API_BASE` | 카카오 API 주소 | `https://kapi.kakao.com` |
| `UPLOAD_LIMIT` | 영상 붙이기·올리기: 사용자마다 10분에 | `20` |
| `AUTH_IP_LIMIT` | `kakao-login` 제한: IP 마다 1분에 | `60` |
| `TRUST_PROXY` | Express `trust proxy` (Caddy 뒤에서 실제 IP) | `loopback, linklocal, uniquelocal` |
| `VIDEO_MAX_BYTES` | 영상 파일 한도 | 30MB |
| `APP_TIMEZONE` | '오늘'과 영상 `HH:mm` 의 기준 | `Asia/Seoul` |
| `UPLOAD_DIR` | 영상 파일을 두는 폴더 | `./data/uploads` |
| `MIGRATIONS_DIR` | 마이그레이션 폴더 | `./drizzle` |

마이그레이션은 서버가 시작할 때 `drizzle/` 을 적용한다. 스키마(`src/db/schema.ts`)를 바꾸면
`npm run db:generate -- --name=<무엇>` 으로 만들고, SQL 을 읽어 본 뒤 커밋한다.
e2e 테스트는 메모리 PGlite(진짜 Postgres 를 WASM 으로)로 돌아서 로컬 Docker 가 필요 없다.
e2e 의 모든 응답은 `api-spec/openapi.yaml` 스키마로 검사한다(`test/support/spec.ts`). 명세에 없는 경로·상태나 모양이 다른 응답은 테스트가 깨진다.
`test/api-spec.spec.ts` 는 `api-spec/examples/*.json` 이 스키마에 맞는지 본다.

## API

명세는 [`api-spec/`](api-spec/) 에 있다.
- [`api-spec/README.md`](api-spec/README.md): 흐름, rel 목록, 상태별 링크 표, 화면별 예시
- [`api-spec/openapi.yaml`](api-spec/openapi.yaml): OpenAPI 3.1
- `api-spec/examples/*.json`: 목 응답

Swagger UI 는 로컬 개발 서버의 `/api/docs` 에 있다. 데코레이터로 만들지 않고 `api-spec/openapi.yaml` 을 그대로 띄운다(`SWAGGER=off` 로 끈다).

명세가 단일 출처다. 구현이 명세와 다르면 명세를 먼저 고친다.

## 코드 지도

| 곳 | 하는 일 |
|---|---|
| `src/hal/hal.ts` | HAL 빌더 `hal(props).link().action().when().embed()` — 모든 링크는 이것으로만 단다 |
| `src/hal/hal.interceptor.ts` | `HalResource` 를 `application/hal+json` 으로 내보낸다 (전역) |
| `src/hal/routes.ts` | 모든 주소. 서버도 주소는 여기서만 만든다 |
| `src/*/representations.ts`, 각 컨트롤러의 `*Resource()` | 상태에 따라 링크를 다는 곳 |
| `src/db/schema.ts`, `drizzle/` | 테이블과 마이그레이션 |
| `src/auth/` | 카카오 로그인 · Bearer 검증 |
| `test/support/app.ts` | 메모리 PGlite 로 앱을 띄우고, 링크만 따라가는 테스트 클라이언트 |
