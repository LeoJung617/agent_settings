# Agent Toolkit

> 2026-12-18 agent_settings에서 이름을 바꿨습니다(담긴 것이 설정이 아니라 도구 목록과 설치기라서). 옛 주소는 GitHub가 새 주소로 넘겨 줍니다. 옛 마켓플레이스 이름(agent-settings)으로 붙인 에이전트는 아래 표의 명령으로 다시 붙입니다.

## AI 에이전트 원클릭 세팅 (`installer/`)

**👉 웹 화면 (누구나 열 수 있음): https://leojung617.github.io/agent_toolkit/**
고를 AI와 항목을 체크하면 설치 명령이 만들어집니다. 바뀐 내역은 [CHANGELOG.md](CHANGELOG.md) 에 있습니다. 화면의 「어떤 항목이 있는지 먼저 둘러보기」가 전체 항목 안내입니다.

AI 코딩 에이전트에 쓸 플러그인·스킬·MCP 목록(40여 개)과, 그중 프로젝트에 맞는 것을 골라 **한 번에 설치하는** 도구(`plugin-picker`)입니다.
**Claude Code, Codex(OpenAI), Gemini CLI(Google), Grok Build(xAI)** 4종에 고른 에이전트마다 맞는 방식으로 설치합니다. 처음 목록은 「클로드 코드 플러그인 34개」 설치 가이드(2026-11-28)에서 가져왔습니다.

### 시작하는 5가지 방법

| 방법 | 누가 | 어떻게 |
| --- | --- | --- |
| 에이전트에게 주소만 주기 | 아무것도 설치하고 싶지 않은 사람 | 프로젝트 폴더에서 쓰는 에이전트에게 “https://github.com/LeoJung617/agent_toolkit 의 AGENTS.md 를 읽고 이 프로젝트에 맞게 세팅해줘” |
| 에이전트에게 맡기기 | 에이전트를 이미 쓰는 사람 | 아래 표의 한 줄을 한 번 실행 → 프로젝트 폴더에서 “이 프로젝트에 맞게 세팅해줘” |
| 무엇이 있는지 보기 | 처음 보는 사람 | [항목 안내](https://leojung617.github.io/agent_toolkit/guide.html)(`installer/guide.html`)에서 전체 목록·하는 일·요청 문장 확인 → 에이전트에게 “「항목 이름」 설치해줘” |
| 웹 화면에서 고르기 | 처음 쓰는 사람 | [웹 화면](https://leojung617.github.io/agent_toolkit/) (또는 `installer/index.html`)을 열고 붙일 AI와 항목을 고른 뒤 명령 복사 → 터미널에 붙여넣기 |
| 명령줄 | 스크립트·CI | `node installer/cli.js recommend --dir . --goal "하려는 일" --for codex` → `node installer/cli.js install --recommended --for codex --yes` |

| 에이전트 | 세팅 도구(plugin-picker) 붙이기 | 부르기 |
| --- | --- | --- |
| Claude Code | `claude plugin install plugin-picker --marketplace LeoJung617/agent_toolkit` | `/plugin-picker:setup` |
| Codex | `codex plugin marketplace add LeoJung617/agent_toolkit` 후 `codex plugin add plugin-picker@agent-toolkit` | “이 프로젝트에 맞게 세팅해줘” |
| Gemini CLI | `gemini skills install https://github.com/LeoJung617/agent_toolkit --path installer/skills/setup --consent` | “이 프로젝트에 맞게 세팅해줘” (처음에 `~/.agent-toolkit` 로 도구를 받음) |
| Grok Build | `grok plugin marketplace add LeoJung617/agent_toolkit` 후 `grok plugin install plugin-picker --trust` | `/plugin-picker:setup` |

`--for` 는 설치할 에이전트입니다 (`claude,codex,gemini,grok` 중 쉼표로, 기본 `auto` 는 이 컴퓨터에 있는 것).

### 에이전트 모드가 하는 일 (`installer/skills/setup/SKILL.md`)

1. README·package.json 등을 읽고 프로젝트 목적을 한 문장으로 정리합니다.
2. `cli.js recommend` 로 파일 구성·키워드 기반 추천을 받고, 카탈로그 설명을 읽어 직접 판단해 더하거나 뺍니다. 훅·유료·약관 항목은 근거가 있을 때만 넣습니다.
3. 항목, 하는 일, 이 프로젝트에 필요한 이유를 표로 보여 주고 확인을 받습니다.
4. 기본 장비는 `--scope user`, 이 프로젝트에만 필요한 것은 `--scope project` 로 설치합니다. 로그인처럼 사람이 해야 하는 단계는 실행하지 않고 끝에 안내합니다.

### 웹 화면 쓰는 법

화면 맨 위에 두 길이 있습니다. **방법 A**는 문장 하나를 복사해 프로젝트 폴더의 AI에게 보내는 것(위 표의 「에이전트에게 주소만 주기」), **방법 B**는 직접 고르는 것입니다. 방법 B 순서:

1. 환경(Windows / macOS / Linux / WSL)을 고릅니다.
2. 설치할 AI(Claude Code / Codex / Gemini CLI / Grok Build, 여러 개 가능)를 고릅니다.
3. 주로 하는 일(웹·앱 개발, 영상, 마케팅 등)을 고르면 추천 항목이 체크됩니다.
4. 항목 목록에서 「무엇을 해 주나요」를 펼쳐 보고 직접 더하거나 뺍니다.
5. 적용 범위(내 모든 프로젝트 / 지금 폴더)를 고르고 **설치 명령 만들기** → **명령 복사** → 터미널(Windows는 PowerShell)에 붙여넣고 엔터.

### 분류 기준

| 구분 | 항목 | 기준 |
| --- | --- | --- |
| 기본 장비 (기본 체크) | Claude Code Setup, Superpowers, Karpathy Skills | 누구에게나 도움이 되고, 훅·로그인·요금이 없어 부작용이 적음 |
| 작업 영역 추천 | 영역별 (도구 목록의 `profiles`) | 고른 영역에 맞으면 자동 체크 |
| 그 밖의 선택 | 나머지 | 직접 체크 |

### 에이전트마다 어떻게 설치하나

도구 목록의 설치 단계는 Claude 기준으로 적혀 있고, 생성기(`installer/generator.js`)가 에이전트마다 옮깁니다.

| 단계 | Claude Code | Codex | Gemini CLI | Grok Build |
| --- | --- | --- | --- | --- |
| 플러그인 | `claude plugin install` | `codex plugin marketplace add` + `codex plugin add 이름@마켓` (Claude 마켓플레이스를 그대로 읽음) | Gemini 확장이 있으면 `gemini extensions install`, 없으면 그 저장소의 스킬만 `npx skills add` (훅·명령은 빠짐) | `grok plugin marketplace add` + `grok plugin install --trust` |
| MCP | `claude mcp add` | `codex mcp add` (`--url` 로 원격) | `gemini mcp add -s user\|project` | `grok mcp add` |
| 스킬 | `npx skills add … -a claude-code` | `-a codex` (`~/.agents/skills`) | `-a gemini-cli` (`~/.agents/skills`) | `-a grok` (`~/.grok/skills`) |
| 프로젝트 범위 | 됨 | 스킬만 (플러그인·MCP는 사용자 범위) | MCP·스킬 (확장은 사용자 범위) | MCP·스킬 (플러그인은 사용자 범위) |

- 확인한 것 (2026-12-07): Codex CLI 0.174.0, Gemini CLI 0.72.1 을 실제로 설치해 플러그인 항목 14개 전부와 MCP·스킬을 깔아 봤습니다 (두 번 돌려도 실패 없음). Grok Build 는 설치 파일을 받을 수 없어 공식 문서(xai-org/grok-build) 기준 명령이고 실제 실행은 못 해 봤습니다.
- 한 에이전트에서만 되는 항목은 항목의 `agents` 로 적습니다 (예: Claude Code Setup 은 Claude 전용, ECC 는 Gemini 제외, Agency Agents 는 Grok 제외). 연결 명령이 에이전트마다 다른 단계는 단계의 `agents` 로 나눕니다 (예: Graphify `--platform codex`, Claude-Mem `--ide codex`).
- 채팅 앱(Claude Desktop 채팅, claude.ai, ChatGPT, Gemini)은 설치 대상이 아닙니다. 앱 화면이 자주 바뀌어 자동 설정이 쉽게 깨지므로, 앱 설정의 커넥터 화면에 MCP 서버 주소를 넣는 공통 방법을 `installer/guide.html` 「채팅 앱에서 쓰려면」에서 안내합니다. 커넥터로 붙는 항목은 `items.json` 의 `connector` 주소가 있는 것입니다.

### 설치 스크립트가 하는 일

- 고른 에이전트(Claude Code, Codex, Gemini CLI, Grok Build)가 없으면 공식 방법으로 설치할지 묻습니다. 끝내 없으면 그 에이전트의 항목만 건너뜁니다.
- 필요한 도구(Node.js, uv, Git, Python, Docker)를 확인합니다. uv는 없으면 자동 설치하고, 나머지가 없으면 그 항목만 건너뜁니다.
- 플러그인은 `claude plugin install … --scope user|project` 로 설치합니다. Claude Code 2.1.292 이상이면 `--marketplace` 한 줄 설치, 그보다 낮으면 마켓플레이스 추가 후 설치합니다.
- MCP는 `claude mcp add` 로 등록합니다(이미 있으면 건너뜀). Windows에서 npx 기반 MCP는 `cmd /c` 로 감쌉니다.

### 어디에 적용되나

| 설치한 곳 | Desktop 앱 Code 탭 |
| --- | --- |
| Windows / macOS, 내 모든 프로젝트 범위 | 그대로 씀 (같은 `~/.claude`, 2026-12-06 Windows Desktop 18.35363 에서 확인) |
| WSL | 환경 선택에서 WSL 배포판을 고르면 스킬·MCP 씀. **플러그인은 WSL 세션에서 지원 안 됨** (공식 문서) |
- 항목 하나가 실패해도 계속 진행하고, 끝에 완료·실패·건너뜀과 “다음에 할 일”을 정리해 보여 줍니다.

### 도구 목록을 바꾸는 법

코드는 건드리지 않고 `installer/catalog/` 의 데이터만 고칩니다. 필드와 설치 단계 형식, 추가 순서는 [`installer/catalog/README.md`](installer/catalog/README.md) 에 있고, 목록을 바꾸면 `installer/.claude-plugin/plugin.json` 의 `version` 을 올려야 합니다 (안 올리면 테스트 실패). 에이전트용 안내는 저장소 맨 위 [`AGENTS.md`](AGENTS.md) 입니다.

| 파일 | 내용 |
| --- | --- |
| `items.json` | 항목 목록: 설명, 기본 장비(core)·골라 쓰는 장비(pick) 구분(`tier`), 자원 종류(`type`, 없으면 설치 단계로 추정), 작업 영역, 배지, 설치 단계, 지원 에이전트(`agents`, 없으면 전부), 플러그인의 Gemini 확장 주소(`gext`), 채팅 앱 커넥터 주소(`connector`, 원격 MCP만) |
| `meta.json` | 배지의 초보자용 설명(이름과 뜻은 `rules.yaml`), 준비물 정의, 건강 점수 기준(`health`) |
| `released.json` | 플러그인 버전마다 담은 목록 버전 (`build.js` 가 채움) |
| `rules.yaml` | 기준: 자원 종류, 배지 이름, 기본/골라 쓰는 장비 이름, 설치 대상 에이전트 이름, 작업 영역, 모드, 추천 규칙(signals, keywords, overlaps, riskyFlags) |

고친 뒤 `node installer/build.js` 를 실행하면 데이터를 검사하고(없는 항목을 가리키는 규칙, 중복 id, 모르는 작업 영역 등) `catalog.js` 를 다시 만듭니다. 테스트가 `catalog.js` 와 데이터가 어긋나면 실패하므로 빠뜨릴 수 없습니다. 웹 화면 아래쪽과 `recommend` 결과에 데이터 버전이 표시됩니다.

### 새 도구 주간 점검

매주 일요일 GitHub Actions 가 새로 뜨는 도구 후보, 지금 목록 항목의 상태(개발 종료 표시·이동·오래 멈춤·설치 안내 변화), 추천 묶음(작업 영역)을 점검해 「주간 점검」 이슈로 올립니다. 판정은 GitHub 숫자(별·증가·최근 커밋·라이선스·설치 명령)로 하고, SNS 에서 본 것은 「후보 제보」 이슈 양식으로 남깁니다. 목록은 자동으로 바뀌지 않습니다. 같은 날 에이전트가 후보를 검증해 프로젝트 채팅에 보고하고, 사람이 고른 것만 PR 로 반영합니다 (주 단위). 같은 점검이 목록 항목마다 **건강 점수**(5점, 기준은 `catalog/meta.json` `health`)를 매겨 웹 화면에 기준과 함께 보여 줍니다. 자세한 건 [`installer/watch/README.md`](installer/watch/README.md).

### 추천 순서

도구 목록, 배지, 작업 영역, 추천 규칙은 모두 이 저장소 `installer/catalog/` 가 원본이고, 고칠 때는 이 저장소 PR 로 합니다. 다른 서비스와 직접 연결하지 않습니다.

`recommend` 는 프로젝트 파일 신호 → 목표 키워드 순서로 고르고, `/plugin-picker:setup` 을 쓰는 에이전트가 목적을 보고 더하거나 뺍니다. 리버스처럼 `needs_reason` 이 붙은 영역은 이유를 받아 결과 보고에 남깁니다.

### 파일

- `installer/catalog/` — 원본 데이터. `installer/build.js` 가 검사 후 `installer/catalog.js` 로 만듭니다 (직접 고치지 않음).
- `installer/generator.js` — 선택 → bash / PowerShell 스크립트 생성.
- `installer/index.html` — 선택 화면.
- `installer/guide.html` — 안내 페이지: 들어 있는 항목 전체와 에이전트에게 요청하는 법 (catalog.js 를 그대로 읽음).
- `installer/cli.js` — 명령줄 도구: `list`, `recommend`, `script`, `install`. `--json` 이면 기계가 읽는 JSON (`install --yes --json` 은 완료·실패·건너뜀·다음에 할 일).
- `installer/skills/setup/SKILL.md`, `installer/.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json` — 에이전트용 플러그인 `plugin-picker`.
- `installer/yaml-lite.js` — `rules.yaml` 을 읽는 작은 YAML 해석기 (외부 패키지 없음).
- `installer/watch/` — 주간 점검 스크립트와 설정 (`.github/workflows/watch.yml` 이 매주 실행).
- `installer/test/` — `node --test installer/test/*.test.js`

### 알아 둘 점

- 설치 명령은 가이드 PDF와 각 저장소 README 기준이며, 서드파티 저장소는 바뀔 수 있습니다.
- Free LLM API, Agency Agents 는 bash 전용이라 Windows에서는 건너뛰고 WSL에서 설치하도록 안내합니다. Craft Anything 은 데스크톱 앱이라 다운로드 링크만 안내합니다.
