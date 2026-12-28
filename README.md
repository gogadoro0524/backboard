# 109

AI 에이전트와 함께 편집하는 노트와 HTML 대시보드입니다. 내 컴퓨터나 내 Cloudflare 계정에 저장하고 Codex와 Claude에서 같은 문서를 이어서 편집하세요.

## 에이전트로 설치

아래 문장을 에이전트에게 보내세요.

> https://github.com/gogadoro0524/backboard 를 읽고 내 GitHub 계정에 공개 포크한 뒤 내 Cloudflare 계정에 설치해 줘. 설치가 끝나면 접속 주소와 MCP 주소를 알려 줘.

[설치 안내](AGENTS.md) · [비상업적 이용 조건](LICENSE) · [공식 ZIP](https://github.com/gogadoro0524/backboard/releases/latest/download/Backboard-source.zip)

## 직접 설치

macOS 또는 Linux에서 Node.js 24 이상, npm, Git, GitHub CLI와 unzip을 준비하세요. `gh auth status`로 사용할 GitHub 계정을 먼저 확인하세요. 빈 폴더에서 설치 파일을 내려받고 내용을 검토한 뒤 실행하세요.

```sh
curl -fsSLo install.mjs https://raw.githubusercontent.com/gogadoro0524/backboard/v0.2.0/install.mjs
node install.mjs cloud --fork
```

이 명령은 내 GitHub에 공개 포크를 만들고 공식 ZIP의 SHA-256과 포크의 파일을 확인한 뒤 `backboard/`에서 배포합니다. 소스만 공개됩니다. 문서와 소유자 키는 포크에 들어가지 않습니다. 기존 포크에 변경 사항이 있으면 설치가 멈춥니다. 기존 포크를 직접 clone한 뒤 아래 명령을 사용하세요.

- 포크 없이 설치하려면 `--fork`를 빼세요. GitHub 로그인 없이 시작하려면 공식 ZIP을 직접 풀어도 됩니다.
- 로컬에서만 쓰려면 `cloud`를 `local`로 바꾸세요.
- 선택 통계에 동의하면 `--stats`를 추가하세요. 기본값은 꺼짐입니다.

### 집계 범위

GitHub는 릴리스에 첨부한 ZIP의 다운로드 횟수를 제공합니다. 저장소 상단의 Code → Download ZIP, git clone, 포크는 이 수치에 포함되지 않습니다.

`--stats`를 선택하면 공식 다운로드 검증 후 한 번, 설치 후 서버와 로그인을 확인한 다음 한 번 집계 서비스에 요청합니다. 각 요청에는 종류(download, local, cloud), 버전, 해당 설치 폴더에서 생성한 종류별 임의 UUID만 들어갑니다. 서버는 UUID의 해시와 종류, 버전, UTC 날짜를 저장합니다. 네트워크 사업자는 연결 처리 중 IP 주소 등을 볼 수 있습니다. 같은 폴더의 같은 종류는 다시 보내도 한 번만 셉니다. 설치 폴더를 삭제하고 다시 설치하면 새로 집계될 수 있습니다. 통계 전송이 실패해도 설치는 계속됩니다. 앱을 사용할 때는 통계를 보내지 않습니다.

## 이미 소스가 있다면



Node.js 24 이상과 npm이 필요합니다. 받은 코드를 확인하고 이 폴더에서 원하는 명령 하나를 실행하세요.

| 설치할 곳 | 명령 |
| --- | --- |
| 이 컴퓨터 | `node setup.mjs local` |
| 내 Cloudflare 계정 | `node setup.mjs cloud` |

로그인한 브라우저가 열립니다. 원격 터미널에서는 `--no-open`을 붙이고, 본인이 키 파일을 열어 웹 화면에서 로그인하세요. 공개 채팅이나 코드 저장소에 키를 입력하지 마세요.

### 내 컴퓨터

첫 설치 시 패키지를 고정된 버전으로 설치하고 프론트엔드를 빌드한 뒤 로컬 서버를 시작합니다. 기본 주소는 http://127.0.0.1:47351 입니다. 포트가 이미 사용 중이면 BACKBOARD_PORT 환경 변수를 지정하세요. 다시 열려면 같은 명령을, 종료하려면 `node setup.mjs stop`을 실행하세요. 수정한 소스를 반영하려면 먼저 종료한 뒤 다시 실행합니다. 데이터와 키는 이 디렉터리 안의 .private/local 에 있습니다. 외부 기기용 공유 링크가 필요하면 클라우드 설치를 선택하세요.

### 내 클라우드

이 작업은 본인의 Cloudflare 계정에 새 Worker와 SQLite 기반 Durable Object를 만듭니다. 계정 권한과 workers.dev 주소가 필요합니다. 본인 계정에서 승인하고, 요금제와 한도를 확인하세요. 여러 계정이 있으면 원하는 CLOUDFLARE_ACCOUNT_ID를 먼저 지정하세요. 원격 배포 없이 빌드만 확인하려면 `node setup.mjs check-cloud`를 사용합니다.

계정 로그인이 필요하면 브라우저 안내를 따르세요. 비대화형 터미널에서는 설치 후 cloud 폴더에서 `node node_modules/wrangler/bin/wrangler.js login`으로 직접 인증한 뒤 상위 폴더의 설치 명령을 다시 실행하세요. 성공 시 자신의 workers.dev URL 및 MCP 주소가 표시됩니다. 다시 로그인할 때는 `node setup.mjs open-cloud`를 실행하세요. 같은 폴더에서 재배포하면 같은 Worker 이름과 소유자 키를 사용합니다. .private/cloud.json은 소유자 키입니다. 그 외 설정과 함께 .private 폴더를 비공개로 백업하세요. 새 설치에 다른 워크스페이스의 데이터는 옮기지 않습니다.

## 템플릿과 데이터

**템플릿 → 레이아웃**에서 새 HTML 대시보드를 만들고, **컴포넌트**를 기존 문서나 새 문서에 넣을 수 있습니다. **새 템플릿**은 기존 대시보드 또는 직접 입력한 HTML로 만듭니다. 카드에서 **공유**를 눌러 파일이나 코드를 전달하세요. 다른 설치에서는 **가져오기**로 저장합니다. 데이터 행은 제외되며 HTML에 직접 쓴 내용과 필드 구조는 포함됩니다.

대시보드 상단의 **데이터**에서 표와 행을 편집합니다. 로컬과 Cloudflare 모두 보드 버전별로 같은 `datasets` 배열을 저장합니다. 각 표는 보드 안에서 고유한 `slot`, 필드 정의 `fields`와 `records`를 가집니다. 필드 유형은 `text`, `number`, `boolean`입니다. `<span data-bb="sales.amount">—</span>`은 첫 행의 값을 표시합니다. `<!--bb:sales-->`와 `<!--/bb:sales-->`로 감싸면 행마다 반복합니다. 검토 링크에는 HTML에 연결한 값이 표시됩니다.

MCP의 `read_board`로 최신 버전과 데이터를 확인합니다. `update_board`에서 `datasets`를 생략하면 표가 유지되고, 전달하면 표 전체가 교체됩니다. 이전 버전 복원 시 화면과 행이 함께 복원됩니다.

## MCP

앱 사이드바의 MCP 연결에서 에이전트별 키를 직접 만드세요. 읽기 전용 또는 특정 문서로 한정할 수 있습니다. 화면에 표시되는 /mcp 주소와 Bearer 키를 클라이언트의 보안 설정에 추가하세요. 소유자 로그인 키와 MCP 키는 서로 다릅니다. 외부에서 접속하도록 로컬 서버를 개방하지 마세요.

## 수정과 테스트

src에 React UI, server에 문서와 MCP 도구, cloud에 Worker 진입점이 있습니다. 설치 후 `npm test`를 실행할 수 있습니다. .private 및 인증 정보는 절대 공유하지 마세요.

## 업데이트

설치한 폴더의 `.private`를 비공개로 백업하세요. 포크 설치에서는 `git fetch upstream --tags` 후 원하는 릴리스로 `git merge --ff-only <태그>`를 실행하고 변경을 검토합니다. 내 변경과 충돌하면 중단하고 수동으로 병합하세요. `node setup.mjs cloud`로 같은 Worker에 다시 배포합니다. GitHub에 푸시해도 자동으로 배포되지 않습니다.

## 라이선스

[PolyForm Noncommercial 1.0.0](LICENSE)을 적용합니다. 비상업적 목적으로 사용하거나 수정하고 배포할 수 있습니다. 함께 사용하는 외부 라이브러리는 각 라이선스를 따릅니다.
