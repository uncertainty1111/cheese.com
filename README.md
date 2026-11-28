# cheese.com — 108종 확장 변형 체스

체스닷컴(Chess.com) 스타일 다크 UI를 기반으로, **랭킹 티어별 기물 테두리(고티어 다중 그라데이션 & 회전 오로라)**, **108종 페어리 체스 기물**, **정통 체스 39점 드래그 덱 편성**, **가챠·상점/거래소**, **실시간 WebSocket 멀티플레이어 + 치즈닷컴 계정 클라우드 저장**, **PC & 모바일 터치 반응형**을 지원하는 확장 체스 웹 애플리케이션입니다.

## 주요 기능
- **치즈닷컴 계정 & 자동 클라우드 저장** (`netlify/server/index.mjs`, `netlify/database/migrations/`):
  - 비로그인 상태에서는 `user10109190` 같은 임시 게스트 닉네임으로 즉시 플레이할 수 있습니다.
  - 치즈닷컴에 가입·로그인하면 보유 코인, 소환 티켓, 108종 기물 컬렉션, 39점 덱, 레이팅·전적이 Postgres DB(로컬은 `data/accounts.json`)에 자동 저장되어 어느 기기에서도 이어서 플레이할 수 있습니다.
- **실시간 온라인 멀티플레이어** (`public/js/net/multiplayerClient.js`):
  - **⚡ 실시간 서버 (WebSocket `/ws`)**: Netlify Server 및 로컬 서버에서 실시간 동시 접속자 수, 빠른 레이팅 매칭, 공개 대기 방 목록, 4자리 방 코드 및 초대 링크(`?room=CODE`), 원클릭 채팅 이모티콘을 지원합니다.
  - **🌐 P2P 직결 (PeerJS)**: 정적 호스팅 환경에서도 백업으로 즉시 대전 가능합니다.
- **랭킹 티어별 기물 외곽 테두리** (`public/js/pieces/pieceSvg.js`): 둥근 배경 없이 체스 말 자체 외곽선에 티어 색상이 입혀지며, 플래티넘(1400+) 이상 고티어부터 다중 그라데이션·회전 오로라가 적용됩니다.
- **108종 기물 & 39점 드래그 덱 편성** (`public/js/ui/deckBuilderView.js`) 및 **Web Worker AI 대전**.

## 실행 및 GitHub + Netlify 자동 배포
- **로컬 실행**: `Start-FairyChess.bat` 실행 후 `http://localhost:8090` 접속
- **GitHub 푸시**: `Push-To-GitHub.bat` 실행 (또는 `git push -u origin main`)
- **Netlify 자동 배포**: [Netlify 프로젝트 설정](https://app.netlify.com/projects/cheesedotcom/configuration/deploys)에서 GitHub 저장소(`uncertainty1111/cheese.com`, 브랜치 `main`)를 연결하면 `netlify/server/index.mjs` 실시간 WebSocket 서버와 `@netlify/database` Postgres DB가 자동 배포됩니다.
