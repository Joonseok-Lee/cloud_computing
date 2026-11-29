# 작업 규칙

## 1. 이슈 먼저

모든 작업은 GitHub 이슈에서 시작한다.

- 이슈 템플릿은 기능, 버그, 작업 세 가지다.
- 마일스톤(M0–M6)과 `area:*` 라벨을 단다.
- 완료 조건은 테스트로 확인할 수 있는 문장으로 쓴다.

## 2. 브랜치

```
<type>/<이슈>-<짧은-설명>      예) feat/12-calendar-stamp
```

`type` 은 `feat` · `fix` · `chore` · `docs` · `test` · `refactor` · `perf` · `ci` · `build` · `style` 중 하나다.

## 3. 테스트 먼저 (TDD)

1. 완료 조건을 테스트로 옮긴다.
2. 돌려서 **의도한 이유로** 실패하는지 본다.
3. 통과할 만큼만 구현한다.
4. 정리한다.

테스트 위치:

| 앱 | 단위·컴포넌트 | 그 밖 |
|---|---|---|
| server | `src/**/*.spec.ts` (vitest) | `test/*.e2e-spec.ts` |
| mobile | 대상 옆 `*.test.ts(x)` (jest) | |
| admin | 대상 옆 `*.test.ts(x)` | |

## 4. 커밋

```
<type>(#<이슈>): <무엇을 왜>     예) feat(#12): 둘 다 보낸 날은 달력에 초록 도장
```

`.githooks/commit-msg` 가 첫 줄을 검사한다. 처음 한 번 `git config core.hooksPath .githooks` 로 켠다.

## 5. PR

- 제목은 커밋과 같은 모양이다. 머지할 때 squash 커밋 메시지가 된다.
- 본문에는 `Closes #<이슈>` 를 쓴다.
- `pr-check` 가 둘 다 검사한다.
- 화면이 바뀌면 스크린샷이나 영상을 붙인다. 모바일은 실기기로 찍는다.
- CI 가 모두 초록일 때 **Squash and merge** 한다.

## 6. 디자인

- 색, 글꼴, 간격은 디자인 시스템 토큰으로만 쓴다. 하드코딩하지 않는다.
- 글꼴은 Pretendard 하나다.
- 아이콘은 이동(뒤로, 월 넘김, 탭 바, 설정 `>`)에만 쓴다.
- 데이터가 없는 화면도 같이 만든다.

## 7. 비밀값

`.env`, 키, 인증서는 커밋하지 않는다. 배포 값은 GitHub Secrets 와 VM 의 `~/diary/.env` 에만 둔다.
