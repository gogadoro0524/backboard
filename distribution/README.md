# 배포 관리자용 통계

사용자가 설치하는 워크스페이스와 분리된 Cloudflare Worker입니다. 사용자 설치 과정에서는 이 서비스를 배포하지 않습니다.

1. 저장소 루트에서 `npm ci --prefix cloud --ignore-scripts`를 실행합니다.
2. 별도 파일에 무작위 32바이트 이상의 `STATS_KEY` 값을 JSON으로 만듭니다. 파일 권한을 600으로 제한하고 Git에 넣지 마세요.
3. `cloud/node_modules/.bin/wrangler deploy --config distribution/wrangler.json --secrets-file /absolute/path/to/secrets.json`으로 배포합니다.
4. `collector.json`에 `{"origin":"https://backboard-counts.<subdomain>.workers.dev"}`를 기록하고 공식 GitHub 릴리스에 첨부합니다. 이 파일에는 공개 주소만 넣습니다.
5. `GET /v1/totals`에 Authorization Bearer로 관리 키를 보내면 날짜, 종류, 버전별 건수가 반환됩니다. 공개 요청은 401로 거부됩니다.

웹 UI와 사용자 Worker에는 집계 코드가 없습니다. 설치 도구에서 명시적으로 동의한 경우에만 POST 요청을 보냅니다. 보고는 클라이언트가 자발적으로 보내는 신호로 중복 제거는 설치 폴더 단위입니다. 제삼자가 임의 보고를 보낼 수 있으므로 결제나 인증의 근거로 사용하지 마세요.

로컬 검증에는 `cloud/node_modules/.bin/wrangler dev --local --config distribution/wrangler.json --port 47803`과 `BACKBOARD_STATS_PREVIEW=http://127.0.0.1:47803`을 사용합니다. 실제 릴리스는 Git에 포함된 파일만 `git archive --format=zip --prefix=Backboard/ -o ../Backboard-source.zip HEAD`로 생성하세요.
