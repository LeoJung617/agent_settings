# agent_settings

## Claude 원클릭 세팅 (`installer/`)

「클로드 코드 플러그인 34개」 설치 가이드를 바탕으로(이후 항목 추가), 환경과 작업 영역에 맞춰 플러그인·스킬·MCP를 골라 **한 번에 설치하는 명령**을 만들어 주는 화면입니다.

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
4. 기본 장비는 `--scope user`, 이 프로젝트에만 필요한 것은 `--scope project` 로 설치합니다. 로그인처럼 사람이 해야 하는 단계는 실행하지 않고 끝에 안내합니다.

### 웹 화면 쓰는 법

1. `installer/index.html` 을 브라우저로 엽니다.
2. 환경(Windows / macOS / Linux / WSL), 붙일 대상(Claude Code / Claude Desktop 채팅), 적용 범위(내 모든 프로젝트 / 지금 폴더)를 고릅니다.
3. 주로 하는 일(웹·앱 개발, 영상, 마케팅 등)을 고르면 추천 항목이 체크됩니다. 항목마다 “무엇을 해 주나요”를 펼쳐 설명을 보고 직접 더하거나 뺍니다.
4. **설치 명령 만들기** → **명령 복사** → 터미널(Windows는 PowerShell)에 붙여넣고 엔터.

### 분류 기준

| 구분 | 항목 | 기준 |
| --- | --- | --- |
| 기본 장비 (기본 체크) | Claude Code Setup, Superpowers, Karpathy Skills | 누구에게나 도움이 되고, 훅·로그인·요금이 없어 부작용이 적음 |
| 작업 영역 추천 | 영역별 (도구 목록의 `profiles`) | 고른 영역에 맞으면 자동 체크 |
| 그 밖의 선택 | 나머지 | 직접 체크 |

### 설치 스크립트가 하는 일

- Claude Code가 없으면 공식 설치 스크립트로 설치할지 묻습니다.
- 필요한 도구(Node.js, uv, Git, Python, Docker)를 확인합니다. uv는 없으면 자동 설치하고, 나머지가 없으면 그 항목만 건너뜁니다.
- 플러그인은 `claude plugin install … --scope user|project` 로 설치합니다. Claude Code 2.1.292 이상이면 `--marketplace` 한 줄 설치, 그보다 낮으면 마켓플레이스 추가 후 설치합니다.
- MCP는 `claude mcp add` 로 등록합니다(이미 있으면 건너뜀). Windows에서 npx 기반 MCP는 `cmd /c` 로 감쌉니다.
- Claude Desktop 채팅을 고르면 `claude_desktop_config.json` 을 `.bak` 으로 백업한 뒤 MCP를 합쳐 넣습니다. Higgsfield·Supabase 같은 원격 MCP는 `mcp-remote` 로 연결해 처음 쓸 때 브라우저 로그인만 하면 됩니다. 설치한 스킬은 바탕화면 `Claude 스킬 업로드` 폴더에 zip 으로 만들어 두니, Desktop 앱 → 사용자 지정 → 스킬 에서 올리면 채팅에서도 씁니다.

### 어디에 적용되나

| 설치한 곳 | Desktop 앱 Code 탭 | Desktop 채팅 |
| --- | --- | --- |
| Windows / macOS, 내 모든 프로젝트 범위 | 그대로 씀 (같은 `~/.claude`, 2026-12-06 Windows Desktop 18.35363 에서 확인) | MCP는 "Desktop 채팅" 을 고르면 자동, 스킬은 zip 업로드, 플러그인은 안 됨 |
| WSL | 환경 선택에서 WSL 배포판을 고르면 스킬·MCP 씀. **플러그인은 WSL 세션에서 지원 안 됨** (공식 문서) | "Desktop 채팅" 을 고르면 WSL 안의 MCP를 `wsl.exe` 로 감싸 Windows Desktop 설정에 넣음 |
- 항목 하나가 실패해도 계속 진행하고, 끝에 완료·실패·건너뜀과 “다음에 할 일”을 정리해 보여 줍니다.

### 도구 목록을 바꾸는 법

코드는 건드리지 않고 `installer/catalog/` 의 데이터만 고칩니다.

| 파일 | 내용 |
| --- | --- |
| `items.json` | 항목 목록: 설명, 기본 장비(core)·골라 쓰는 장비(pick) 구분(`tier`), 무닌 자원 종류(`type`, 없으면 설치 단계로 추정), 작업 영역, 배지, 설치 단계 |
| `meta.json` | 배지의 초보자용 설명(이름과 뜻은 무닌 기준), 준비물 정의 |

작업 영역과 추천 규칙은 무닌 기준 몫이라 `installer/standards/` 에 있습니다 (아래 참고).

고친 뒤 `node installer/build.js` 를 실행하면 데이터를 검사하고(없는 항목을 가리키는 규칙, 중복 id, 모르는 작업 영역 등) `catalog.js` 를 다시 만듭니다. 테스트가 `catalog.js` 와 데이터가 어긋나면 실패하므로 빠뜨릴 수 없습니다. 웹 화면 아래쪽과 `recommend` 결과에 데이터 버전이 표시됩니다.

### 무닌(2nd brain)과의 관계

| 무엇 | 원본 | 이 저장소에서 |
| --- | --- | --- |
| 기준: 자원 종류, 배지, 기본 장비(core)/골라 쓰는 장비(pick), 추천 규칙, 기록 형식 | 무닌 `standards/wings/wings.yaml` | `installer/standards/wings.yaml` 사본 (+ `SOURCE.json` 에 커밋). 직접 고치지 않음 |
| 도구 목록 | 무닌 `standards/wings/tools.json` | `installer/standards/tools.json` 사본. 무닌에 아직 없으면 `installer/catalog/items.json` 을 씀 |
| 사용 결과 | 무닌 기록 (loadout, feedback) | 세팅 스킬이 남김 |

- `node installer/build.js` 는 도구 목록이 무닌 기준을 지키는지 검사합니다 (자원 종류, 배지, core/pick, 아는 wings 버전). 배지 이름도 wings 에서 가져옵니다.
- 작업 영역(무닌 영역 `area` 가 붙음), 모드(겹쳐 켜는 제약, 예: 비용 절약), 추천 규칙(signals, keywords, overlaps, riskyFlags)도 wings(v3)에서 읽습니다. 추천 순서는 무닌 경험 → 파일 신호 → 목표 키워드입니다. 리버스처럼 `needs_reason` 이 붙은 영역은 이유를 받아 기록에 남깁니다. 웹 화면 아래쪽에 기준 버전이 보입니다.
- **무닌이 기준과 도구 목록 모두의 원본입니다.** 이 저장소에서는 고치지 않고 무닌에 요청합니다. `node installer/sync.js pull <무닌 폴더>` 가 wings.yaml 과 tools.json 을 가져와 검사하고 반영합니다. 매일 예약 작업이 이를 돌려 PR·머지·화면 갱신까지 합니다 (`/plugin-picker:sync` 도 같은 순서). 화면은 데이터만 읽어서 도구가 늘거나 줄어도 코드 수정이 없습니다.
- `/plugin-picker:setup`: 무닌 기준 `recommend_rule` 대로 무닌 자산과 같은 목적(fit)에서 결과가 좋았던 묶음을 먼저 보고, 설치 결과를 loadout 기록으로 남깁니다.

### 파일

- `installer/catalog/` — 원본 데이터. `installer/build.js` 가 검사 후 `installer/catalog.js` 로 만듭니다 (직접 고치지 않음).
- `installer/generator.js` — 선택 → bash / PowerShell 스크립트 생성.
- `installer/index.html` — 선택 화면.
- `installer/cli.js` — 명령줄 도구: `list`, `recommend`, `script`, `install`.
- `installer/skills/setup/SKILL.md`, `installer/.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json` — 에이전트용 플러그인 `plugin-picker`.
- `installer/sync.js`, `installer/skills/sync/SKILL.md` — 무닌 기준과 도구 목록 가져오기.
- `installer/standards/` — 무닌 wings 기준 사본(`SOURCE.json` 에 커밋). `installer/yaml-lite.js` 가 읽습니다.
- `installer/test/` — `node --test installer/test/*.test.js`

### 알아 둘 점

- 설치 명령은 가이드 PDF와 각 저장소 README 기준이며, 서드파티 저장소는 바뀔 수 있습니다.
- Free LLM API, Agency Agents 는 bash 전용이라 Windows에서는 건너뛰고 WSL에서 설치하도록 안내합니다. Craft Anything 은 데스크톱 앱이라 다운로드 링크만 안내합니다.
- Desktop 채팅의 Higgsfield, Supabase 는 `mcp-remote`(서드파티 다리)로 붙입니다. 공식 커스텀 커넥터로 붙이고 싶으면 그쪽만 쓰세요. 둘 다 하면 중복됩니다.
- WSL에서 Desktop 채팅에 붙인 Blender MCP가 Windows 블렌더에 닿으려면 WSL 네트워크를 mirrored 로 바꿔야 합니다.
