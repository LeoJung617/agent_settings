# 카탈로그 원본 (`installer/catalog/`)

세팅 도구의 목록과 기준은 모두 여기 있습니다. 웹 화면, 안내 페이지, `cli.js` 는 이 데이터로 만든 `installer/catalog.js` 를 읽습니다. `catalog.js` 는 직접 고치지 않습니다.

| 파일 | 내용 |
| --- | --- |
| `items.json` | 항목 목록 (아래 필드) |
| `rules.yaml` | 기준: 자원 종류, 배지, 에이전트, 작업 영역(profiles), 모드, 추천 규칙 |
| `meta.json` | 화면에 보일 풀이: 배지 설명(`flagTips`), 설치 요약의 주의 문구(`flagWarns`), 자원 종류 이름·설명(`types`), 에이전트별 세팅 도구 명령·부르는 법·설치 방식(`engineGuide`), 준비물(`needs`), 건강 점수 기준(`health`: 기준마다 화면 글 `label`·`rule` 과 채점 숫자, 숫자를 바꾸면 `rule` 글도 함께), 공식 마켓플레이스, 출처 |
| `released.json` | 플러그인 버전마다 담은 목록 버전. `build.js` 가 채웁니다 |

## 항목 추가·수정 순서

후보는 매주 올라오는 「주간 점검」 이슈에서 고릅니다 (`installer/watch/README.md`, 반영 절차는 AGENTS.md 「주간 점검 반영」).

1. **명령 확인.** 소개 글이나 블로그는 믿지 말고, 그 도구 저장소의 README에서 설치 명령을 확인합니다. 가능하면 실제로 실행해 봅니다.
2. **`items.json` 에 항목 추가.** 아래 필드를 채웁니다. `no` 는 마지막 번호 + 1.
3. **에이전트 범위.** Claude 전용 경로(`~/.claude` 등)에 깔리거나 특정 에이전트에서 안 되면 `agents` 를 적습니다. 에이전트마다 연결 명령이 다르면 단계의 `agents` 로 나눕니다.
4. **추천 규칙(선택).** 파일 신호나 목표 키워드로 추천하려면 `rules.yaml` 의 `recommend.signals`·`keywords` 에 id 를 넣습니다. 역할이 겹치면 `overlaps` 에 적습니다.
5. **플러그인 버전 올리기.** `installer/.claude-plugin/plugin.json` 의 `version` 을 올리고, 저장소 맨 위 `CHANGELOG.md` 에 그 버전을 적습니다. 이미 설치한 사람은 버전이 올라야 새 목록을 받습니다.
6. **생성과 검사.** `node installer/build.js` → `node --test installer/test/*.test.js`. 버전을 안 올렸으면 테스트가 실패합니다.
7. **PR, 머지.** 웹 화면(GitHub Pages)은 머지되면 자동으로 바뀝니다. GitHub 릴리스 `v버전` 은 머지되면 GitHub Actions 가 자동으로 만듭니다.

## 분류·에이전트를 더할 때

웹 화면 두 개는 분류와 에이전트를 모두 `catalog.js` 에서 읽어 그립니다. 화면 코드는 고치지 않고 아래만 채우면 화면 모양은 그대로이고 줄·칩·묶음만 늘어납니다. 빠뜨리면 `build.js` 가 오류를 냅니다.

| 더하는 것 | `rules.yaml` | `meta.json` | 화면에서 |
| --- | --- | --- | --- |
| 작업 영역 | `profiles` 에 `{id, name, hint}` | | 3단계 칩 한 칸, 「그 밖의 항목」 접힌 묶음 하나, 안내 페이지 필터 칩 하나 |
| 모드 | `modes` | | 3단계 칩 한 칸 |
| 자원 종류 | `resource_types` | `types` 에 `{name, desc}` | 안내 페이지 숫자 칸·종류 설명·필터 칩 |
| 배지 | `flags` | `flagTips`, 주의가 필요하면(`riskyFlags`) `flagWarns` 에 `{title, text}` | 항목 태그, 설치 요약 주의 |
| 에이전트 | `engines` | `engineGuide` 에 `{attach, call, installNote}` | 2단계 체크 한 줄, 세팅 도구 탭 하나. 설치 방법은 `generator.js` AGENTS 와 `build.js` AGENT_IDS 에도 |

`cat` 은 분류 체계가 아니라 항목 옆에 붙는 짧은 글자입니다. 걸러 보는 기준은 작업 영역·자원 종류·에이전트·기본 장비(`tier`)입니다.

## `items.json` 항목 필드

| 필드 | 필수 | 뜻 |
| --- | --- | --- |
| `no` | 예 | 화면에 보이는 번호 (중복 불가) |
| `id` | 예 | 소문자·숫자·하이픈. `cli.js --ids` 에 쓰는 이름 |
| `name` | 예 | 표시 이름 |
| `cat` | 예 | 분류 글자 (예: `개발 방법론`) |
| `tier` | 예 | `core` (기본 장비, 기본 체크) 또는 `pick` |
| `type` | | `rules.yaml` 의 `resource_types` 중 하나. 없으면 단계로 추정 (plugin → mcp → skill → setting) |
| `line` | 예 | 한 줄 설명 |
| `what` | 예 | 무엇을 해 주는지 (초보자용 몇 문장) |
| `use` | 예 | 설치 뒤 어떻게 쓰는지 |
| `repo` | 예 | 원본 저장소 주소 |
| `profiles` | 예 | 작업 영역 id 배열 (`rules.yaml` `profiles`). 그 영역을 고르면 자동 체크. 신호·키워드로만 넣을 항목은 `[]` |
| `modes` | | 모드 id 배열 (예: `saver`) |
| `needs` | 예 | 준비물 배열: `node`, `uv`, `git`, `python`, `docker` |
| `flags` | 예 | 배지 배열: `hooks`, `paid`, `login`, `terms`, `remote`, `server`, `manual`. `hooks`·`paid`·`terms`·`server`·`remote` 는 근거가 있을 때만 추천됨 |
| `agents` | | 되는 에이전트만: `claude`, `codex`, `gemini`, `grok`. 없으면 전부 |
| `steps` | 예 | 설치 단계 배열 (아래) |
| `after` | | 설치 뒤 "다음에 할 일" 에 보일 문장 배열 |
| `connector` | | 채팅 앱 커넥터로 붙일 원격 MCP 주소 (https) |

## 설치 단계 (`steps[]`)

모든 단계에 `agents` 를 붙여 특정 에이전트에서만 실행할 수 있습니다. 단계는 Claude 기준으로 적고, `generator.js` 가 에이전트마다 옮깁니다.

| `op` | 필드 | 예 |
| --- | --- | --- |
| `plugin` | `name`, `src` (마켓플레이스 `owner/repo`), `id` (`name@마켓`), `gext` (Gemini 확장 https 주소, 선택) | `{"op":"plugin","name":"superpowers","src":"anthropics/claude-plugins-official","id":"superpowers@claude-plugins-official","gext":"https://github.com/obra/superpowers"}` |
| `skills` | `args` (`npx skills add` 뒤에 붙는 값) | `{"op":"skills","args":"higgsfield-ai/skills"}` |
| `mcp` | `name`, `cmd` (실행 명령 배열) | `{"op":"mcp","name":"blender","cmd":["uvx","mcp-for-blender"]}` |
| `mcphttp` | `name`, `url` | `{"op":"mcphttp","name":"supabase","url":"https://mcp.supabase.com/mcp"}` |
| `clone` | `repo`, `from` (저장소 안 폴더), `match` (글롭), `to` (`skills`) | `{"op":"clone","repo":"https://github.com/x/y.git","from":"skills","match":"ig-*","to":"skills"}` |
| `run` | `label`, `sh`, `ps` (PowerShell 명령, 없으면 `null`), `interactive` (사람이 직접 해야 하면 true), `why` (`ps` 가 null 인 이유) | `{"op":"run","label":"초기 설정","sh":"agent-reach setup","ps":"agent-reach setup","interactive":true}` |

모르는 키를 쓰면 `build.js` 가 오류를 냅니다 (예: `profile`, `agent` 같은 오타).
