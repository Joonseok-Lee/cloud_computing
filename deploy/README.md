# VM 배포

VM 한 대에 전부 올라간다. 모바일 앱은 VM 에 올라가지 않는다. 스토어나 TestFlight 로 나가고, 이 VM 의 `/api` 를 부른다.

```
              인터넷 :80 :443
                    │
             ┌──────┴──────┐
             │  web (Caddy) │  HTTPS 인증서 자동 발급·갱신
             │  /api/*   → server:3000
             │  그 밖    → 응답 없이 끊음
             └──────┬──────┘
             ┌──────┴──────┐      ┌────────────┐
             │ server (Nest)│ ───▶ │ db (Postgres)│  볼륨 db_data
             └─────────────┘      └────────────┘
```

| 파일 | 하는 일 |
|---|---|
| `bootstrap.sh` | 매 배포 때 먼저 돈다. Docker·Compose 가 없으면 Docker 공식 저장소에서 설치하고, 서비스를 켜고, 접속 사용자를 docker 그룹에 넣는다. ufw 가 켜져 있으면 22·80·443 을 연다. 메모리가 2GB 보다 작으면 스왑 2GB 를 만든다. 몇 번 돌려도 결과가 같다. |
| `deploy.sh` | `.env` 를 만들고 고친다. DB 비밀번호는 처음 한 번만 만든다. GHCR 에서 이번 커밋 이미지를 받아 띄우고, API 가 살아날 때까지 기다린다. |
| `docker-compose.yml` | web · server · db 세 컨테이너 |
| `Caddyfile` | `DOMAIN` 으로 Let's Encrypt 인증서를 받고 `/api` 만 서버로 넘긴다. 없는 경로는 응답하지 않는다 |
| `web.Dockerfile` | 정적 파일 빌드와 Caddy 를 한 이미지로 |

## 처음 한 번만 할 일

VM 에 SSH 로 들어갈 일은 없다. 클라우드 콘솔과 GitHub 설정만 하면 된다.

1. **배포용 키 만들기** (내 컴퓨터)
   ```bash
   ssh-keygen -t ed25519 -f ~/.ssh/diary-deploy -N "" -C diary-deploy
   ```
2. **VM 만들기.** Ubuntu 22.04·24.04 또는 Debian 12를 쓰고, 메모리는 1GB 이상(2GB 권장)으로 잡는다.
   - 만들 때 SSH 공개 키로 `~/.ssh/diary-deploy.pub` 내용을 넣는다. 클라우드가 키를 따로 준다면(AWS `.pem` 등) 그 키를 그대로 써도 된다.
   - 공인 IP를 고정한다. 탄력적 IP나 고정 외부 IP를 쓰면 된다.
3. **클라우드 방화벽(보안 그룹)에서 들어오는 포트 열기:** 22/tcp, 80/tcp, 443/tcp, 443/udp
   - 80·443이 닫혀 있으면 인증서를 받을 수 없다.
   - 이 규칙은 VM 안에서 바꿀 수 없어서 스크립트가 대신 못 한다.
4. **GitHub 저장소 → Settings → Secrets and variables → Actions**

   | 종류 | 이름 | 값 |
   |---|---|---|
   | Secret | `VM_HOST` | VM 공인 IP (또는 호스트 이름) |
   | Secret | `VM_USER` | `ubuntu` (AWS·GCP Ubuntu 기본), `azureuser` 등 |
   | Secret | `VM_SSH_KEY` | `~/.ssh/diary-deploy` 개인 키 파일 내용 전체 |
   | Secret | `VM_SSH_PORT` | (선택) 22 가 아니면 |
   | Secret | `VM_KNOWN_HOSTS` | VM 호스트 키. `ssh-keyscan -p <포트> <IP>` 결과 전체. 비워 두면 첫 배포가 지금 보이는 키를 로그에 찍고 멈추니, 콘솔의 키 지문과 맞는지 보고 넣는다 |
   | Variable | `DOMAIN` | (선택) 산 도메인. A 레코드를 VM IP로 먼저 연결한다 |
   | Variable | `IMAGE_PLATFORMS` | (선택) ARM VM(Oracle Ampere, AWS Graviton)이면 `linux/arm64`. 틀리면 배포가 VM 아키텍처를 알려 주고 멈춘다 |
   | Secret | `KAKAO_ADMIN_KEY` | 카카오 앱의 Admin 키. 카카오 '연결 끊기' 콜백을 확인한다. 콜백 URL `https://<DOMAIN>/api/auth/kakao/unlink` 을 카카오 디벨로퍼스에 등록 |
   | Variable | `KAKAO_APP_ID` | 카카오 디벨로퍼스 → 내 애플리케이션 → 앱 ID(숫자). 사용자 로그인(카카오)에 필요 |

   `DOMAIN` 이 없으면 `<IP 점을 대시로>.sslip.io` 를 쓴다. 예를 들어 `203.0.113.10` 은 `https://203-0-113-10.sslip.io` 가 된다. 이 이름도 Let's Encrypt 정식 인증서를 받는다.

이제 `main` 에 서버·웹·배포 파일이 바뀌어 들어가면 자동으로 배포된다. 손으로 돌리려면 Actions → deploy → Run workflow 를 누른다.

## 배포가 하는 일 (`.github/workflows/deploy.yml`)

1. 서버 테스트(lint·unit·e2e·build)와 웹 빌드를 돌린다.
2. `diary-server`, `diary-web` 이미지를 `ghcr.io/<owner>/…:sha-<7자리>` 와 `:latest` 로 푸시한다.
3. SSH로 `~/diary/` 에 배포 파일을 보낸 뒤 `bootstrap.sh`, 이어서 `deploy.sh` 를 돌린다.
   - GHCR 토큰은 표준 입력으로만 넘기고, 받은 뒤 바로 로그아웃한다.
4. `https://<DOMAIN>/api/health` 가 `{"status":"ok"}` 를 줄 때까지 확인한다. 첫 배포는 인증서 발급 때문에 1분쯤 걸린다.

시크릿이 아직 없으면 2단계까지만 하고 배포는 건너뛴다. 실패로 치지 않는다. VM 배포와 `:latest` 태그는 `main` 에서만 한다.

## 되돌리기

Actions에서 잘 되던 예전 deploy 실행을 열고 **Re-run all jobs** 를 누른다. 그 커밋 이미지로 다시 띄운다.

## 문제 볼 때

- 실패하면 마지막 단계가 `docker compose ps` 와 로그를 남긴다.
- 인증서가 안 나오면 대부분 80·443이 닫혀 있거나 DOMAIN이 다른 IP를 가리키는 경우다.
- VM 안 파일 위치:
  - `~/diary/.env`: DB 비밀번호가 들어 있다. 지우면 새 비밀번호가 생겨 기존 DB에 못 붙는다.
  - 볼륨 `diary_db_data`: DB
  - 볼륨 `diary_caddy_data`: 인증서
