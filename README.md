# agent_settings

## Claude 원클릭 세팅 (`installer/`)

「클로드 코드 플러그인 34개」 설치 가이드를 바탕으로, 환경과 작업 영역에 맞춰 플러그인·스킬·MCP를 골라 **한 번에 설치하는 명령**을 만들어 주는 화면입니다.

### 쓰는 법

1. `installer/index.html` 을 브라우저로 엽니다.
2. 환경(Windows / macOS / Linux / WSL), 붙일 대상(Claude Code / Claude Desktop 채팅), 적용 범위(내 모든 프로젝트 / 지금 폴더)를 고릅니다.
3. 주로 하는 일(웹·앱 개발, 영상, 마케팅 등)을 고르면 추천 항목이 체크됩니다. 항목마다 “무엇을 해 주나요”를 펼쳐 설명을 보고 직접 더하거나 뺍니다.
4. **설치 명령 만들기** → **명령 복사** → 터미널(Windows는 PowerShell)에 붙여넣고 엔터.

### 분류 기준

| 구분 | 항목 | 기준 |
| --- | --- | --- |
| 공통 필수 (기본 체크) | Claude Code Setup, Superpowers, Karpathy Skills | 누구에게나 도움이 되고, 훅·로그인·요금이 없어 부작용이 적음 |
| 작업 영역 추천 | 영역별 (catalog.js 의 `profiles`) | 고른 영역에 맞으면 자동 체크 |
| 그 밖의 선택 | 나머지 | 직접 체크 |

### 설치 스크립트가 하는 일

- Claude Code가 없으면 공식 설치 스크립트로 설치할지 묻습니다.
- 필요한 도구(Node.js, uv, Git, Python, Docker)를 확인합니다. uv는 없으면 자동 설치하고, 나머지가 없으면 그 항목만 건너뜁니다.
- 플러그인은 `claude plugin install … --scope user|project` 로 설치합니다. Claude Code 2.1.292 이상이면 `--marketplace` 한 줄 설치, 그보다 낮으면 마켓플레이스 추가 후 설치합니다.
- MCP는 `claude mcp add` 로 등록합니다(이미 있으면 건너뜀). Windows에서 npx 기반 MCP는 `cmd /c` 로 감쌉니다.
- Claude Desktop 채팅을 고르면 `claude_desktop_config.json` 을 `.bak` 으로 백업한 뒤 MCP만 합쳐 넣습니다.
- 항목 하나가 실패해도 계속 진행하고, 끝에 완료·실패·건너뜀과 “다음에 할 일”을 정리해 보여 줍니다.

### 파일

- `installer/catalog.js` — 34개 항목 데이터 (설명, 분류, 설치 방식, 주의점). 항목을 바꾸려면 여기만 고치면 됩니다.
- `installer/generator.js` — 선택 → bash / PowerShell 스크립트 생성.
- `installer/index.html` — 선택 화면.
- `installer/test/` — `node --test installer/test/*.test.js`

### 알아 둘 점

- 설치 명령은 가이드 PDF와 각 저장소 README 기준이며, 서드파티 저장소는 바뀔 수 있습니다.
- Free LLM API, Agency Agents 는 bash 전용이라 Windows에서는 건너뛰고 WSL에서 설치하도록 안내합니다. Craft Anything 은 데스크톱 앱이라 다운로드 링크만 안내합니다.
- Higgsfield, Supabase 의 Desktop 채팅 연결은 커넥터 화면에서 URL을 직접 추가해야 합니다(스크립트 마지막에 안내).
