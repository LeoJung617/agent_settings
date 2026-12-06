# agent_settings

## Claude 원클릭 세팅 (`installer/`)

「클로드 코드 플러그인 34개」 설치 가이드를 바탕으로, 환경과 작업 영역에 맞춰 플러그인·스킬·MCP를 골라 **한 번에 설치하는 명령**을 만들어 주는 화면입니다.

### 시작하는 3가지 방법

| 방법 | 누가 | 어떻게 |
| --- | --- | --- |
| 에이전트에게 맡기기 | Claude Code 쓰는 사람 | `claude plugin install plugin-picker --marketplace LeoJung617/agent_settings` 한 번 실행 → 프로젝트 폴더에서 `/plugin-picker:setup` 또는 “이 프로젝트에 맞게 세팅해줘” |
| 웹 화면에서 고르기 | 처음 쓰는 사람 | 공유 링크(또는 `installer/index.html`)를 열고 고른 뒤 명령 복사 → 터미널에 붙여넣기 |
| 명령줄 | 스크립트·CI | `node installer/cli.js recommend --dir . --goal "하려는 일"` → `node installer/cli.js install --recommended --yes` |

저장소가 비공개인 동안에는 저장소에 접근 권한이 있는 사람만 플러그인을 설치할 수 있습니다 (git 인증 사용).

### 에이전트 모드가 하는 일 (`installer/skills/setup/SKILL.md`)

1. README·package.json 등을 읽고 프로젝트 목적을 한 문장으로 정리합니다.
2. `cli.js recommend` 로 파일 구성·키워드 기반 추천을 받고, 카탈로그 설명을 읽어 직접 판단해 더하거나 뺍니다. 훅·유료·약관 항목은 근거가 있을 때만 넣습니다.
3. 항목, 하는 일, 이 프로젝트에 필요한 이유를 표로 보여 주고 확인을 받습니다.
4. 공통 필수는 `--scope user`, 이 프로젝트에만 필요한 것은 `--scope project` 로 설치합니다. 로그인처럼 사람이 해야 하는 단계는 실행하지 않고 끝에 안내합니다.

### 웹 화면 쓰는 법

1. `installer/index.html` 을 브라우저로 엽니다.
2. 환경(Windows / macOS / Linux / WSL), 붙일 대상(Claude Code / Claude Desktop 채팅), 적용 범위(내 모든 프로젝트 / 지금 폴더)를 고릅니다.
3. 주로 하는 일(웹·앱 개발, 영상, 마케팅 등)을 고르면 추천 항목이 체크됩니다. 항목마다 “무엇을 해 주나요”를 펼쳐 설명을 보고 직접 더하거나 뺍니다.
4. **설치 명령 만들기** → **명령 복사** → 터미널(Windows는 PowerShell)에 붙여넣고 엔터.

### 분류 기준

| 구분 | 항목 | 기준 |
| --- | --- | --- |
| 공통 필수 (기본 체크) | Claude Code Setup, Superpowers, Karpathy Skills | 누구에게나 도움이 되고, 훅·로그인·요금이 없어 부작용이 적음 |
| 작업 영역 추천 | 영역별 (`catalog/items.json` 의 `profiles`) | 고른 영역에 맞으면 자동 체크 |
| 그 밖의 선택 | 나머지 | 직접 체크 |

### 설치 스크립트가 하는 일

- Claude Code가 없으면 공식 설치 스크립트로 설치할지 묻습니다.
- 필요한 도구(Node.js, uv, Git, Python, Docker)를 확인합니다. uv는 없으면 자동 설치하고, 나머지가 없으면 그 항목만 건너뜁니다.
- 플러그인은 `claude plugin install … --scope user|project` 로 설치합니다. Claude Code 2.1.292 이상이면 `--marketplace` 한 줄 설치, 그보다 낮으면 마켓플레이스 추가 후 설치합니다.
- MCP는 `claude mcp add` 로 등록합니다(이미 있으면 건너뜀). Windows에서 npx 기반 MCP는 `cmd /c` 로 감쌉니다.
- Claude Desktop 채팅을 고르면 `claude_desktop_config.json` 을 `.bak` 으로 백업한 뒤 MCP만 합쳐 넣습니다.
- 항목 하나가 실패해도 계속 진행하고, 끝에 완료·실패·건너뜀과 “다음에 할 일”을 정리해 보여 줍니다.

### 목록·추천·기준을 바꾸는 법

코드는 건드리지 않고 `installer/catalog/` 의 데이터만 고칩니다.

| 파일 | 내용 |
| --- | --- |
| `items.json` | 항목 목록: 설명, 공통 필수 여부(`tier`), 작업 영역, 배지, 설치 단계 |
| `profiles.json` | 작업 영역 |
| `rules.json` | 프로젝트 분석 규칙(`signals`), 목표 키워드(`keywords`), 겹치는 조합(`overlaps`), 근거 없이 넣지 않을 배지(`riskyFlags`) |
| `meta.json` | 배지·준비물 정의 |

고친 뒤 `node installer/build.js` 를 실행하면 데이터를 검사하고(없는 항목을 가리키는 규칙, 중복 id, 모르는 작업 영역 등) `catalog.js` 를 다시 만듭니다. 테스트가 `catalog.js` 와 데이터가 어긋나면 실패하므로 빠뜨릴 수 없습니다. 웹 화면 아래쪽과 `recommend` 결과에 데이터 버전이 표시됩니다.

### 2nd brain 과의 관계 (원본은 git)

- 기준(도구 목록, 설명, 공통 필수 여부, 추천 규칙)의 원본은 이 저장소의 `installer/catalog/` 입니다. 바꾸는 일은 모두 PR 로 하고, 리뷰·이력·데이터 검사·삭제가 여기서 이뤄집니다.
- 2nd brain(self-assetizer)은 제안과 경험이 쌓이는 곳입니다. 도구 하나당 항목 하나(`setup-<id>`)와 규칙 항목 하나(`setup-catalog-rules`)가 참고본으로 있고, 본문의 ```` ```json setup-catalog ```` 블록을 고쳐 제안을 남깁니다.
- Claude Code 에서 `/plugin-picker:sync` → 2nd brain 에서 **proven** 이 된 제안만 골라 저장소에 PR 을 엽니다. candidate 는 목록으로만 보여 주고, 2nd brain 에 없다고 저장소 항목을 지우지 않습니다. 받을지는 PR 리뷰에서 정합니다.
- PR 이 머지되면 같은 스킬로 바뀐 항목을 2nd brain 참고본에 다시 올립니다.
- `/plugin-picker:setup` 은 2nd brain 의 경험을 판단에 참고만 하고, 카탈로그를 덮어쓰지 않습니다.
- 2nd brain 에서 proven 인 항목은 웹 화면에 "검증됨" 으로 표시됩니다.

### 파일

- `installer/catalog/` — 원본 데이터. `installer/build.js` 가 검사 후 `installer/catalog.js` 로 만듭니다 (직접 고치지 않음).
- `installer/generator.js` — 선택 → bash / PowerShell 스크립트 생성.
- `installer/index.html` — 선택 화면.
- `installer/cli.js` — 명령줄 도구: `list`, `recommend`, `script`, `install`.
- `installer/skills/setup/SKILL.md`, `installer/.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json` — 에이전트용 플러그인 `plugin-picker`.
- `installer/sync.js`, `installer/skills/sync/SKILL.md` — 2nd brain 제안 반영과 참고본 갱신.
- `installer/test/` — `node --test installer/test/*.test.js`

### 알아 둘 점

- 설치 명령은 가이드 PDF와 각 저장소 README 기준이며, 서드파티 저장소는 바뀔 수 있습니다.
- Free LLM API, Agency Agents 는 bash 전용이라 Windows에서는 건너뛰고 WSL에서 설치하도록 안내합니다. Craft Anything 은 데스크톱 앱이라 다운로드 링크만 안내합니다.
- Higgsfield, Supabase 의 Desktop 채팅 연결은 커넥터 화면에서 URL을 직접 추가해야 합니다(스크립트 마지막에 안내).
