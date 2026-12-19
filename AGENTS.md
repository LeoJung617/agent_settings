# AGENTS.md — 에이전트용 안내

이 저장소(**Agent Toolkit**, 저장소 이름 agent_toolkit, 옛 이름 agent_settings)는 AI 에이전트 원클릭 세팅 도구(plugin-picker)입니다. 플러그인·스킬·MCP 목록(카탈로그)에서 프로젝트에 맞는 것을 골라 Claude Code, Codex CLI, Gemini CLI, Grok Build 에 설치합니다. 사람용 설명은 `README.md`, 사람이 직접 고르는 웹 화면은 https://leojung617.github.io/agent_toolkit/ 입니다 (같은 화면이 claude.ai 아티팩트 https://claude.ai/artifact/BuYNkwMpS4RasfExqTVTgP 에도 있음) (사용자가 직접 고르고 싶어 하면 이 주소를 알려 주세요).

필요한 것은 Node.js 하나입니다. 외부 패키지가 없어 `npm install` 이 필요 없습니다. 다른 서비스나 계정 없이 이 저장소만으로 동작합니다.

바뀐 내역은 [`CHANGELOG.md`](CHANGELOG.md) 입니다.

## 이 주소만 받았다면 (설치 없이 바로)

사용자가 다른 프로젝트에서 "https://github.com/LeoJung617/agent_toolkit 보고 이 프로젝트에 맞게 세팅해줘" 처럼 이 저장소 주소만 줬다면, plugin-picker 를 붙이지 않고 이렇게 합니다.

1. 도구를 받습니다. 이미 있으면 최신으로 맞춥니다.
   `git clone --depth 1 https://github.com/LeoJung617/agent_toolkit ~/.agent-toolkit` (있으면 `git -C ~/.agent-toolkit pull --ff-only`)
2. `~/.agent-toolkit/installer/skills/setup/SKILL.md` 를 읽고 그 절차를 그대로 따릅니다. `CLI` 는 `~/.agent-toolkit/installer/cli.js`, `--dir` 는 사용자의 프로젝트 폴더입니다. 설치 전에 표로 확인을 받는 3단계를 건너뛰지 않습니다.
3. 명령을 실행할 수 없는 환경(웹 채팅 등)이면 원본 데이터를 직접 읽고 추천만 합니다: `https://raw.githubusercontent.com/LeoJung617/agent_toolkit/main/installer/catalog/items.json` (항목·설치 단계), `.../installer/catalog/rules.yaml` (추천 규칙). 설치 명령은 사용자가 터미널에서 실행하도록 넘깁니다.

## 무엇을 하려는지에 따라

| 하려는 일 | 읽을 곳 / 실행할 것 |
| --- | --- |
| 사용자 프로젝트를 세팅 (항목 골라 설치) | `installer/skills/setup/SKILL.md` 의 절차를 따릅니다 (주소만 받았으면 위 절) |
| 목록만 보기 | `node installer/cli.js list --json` |
| 항목 추가·수정 | `installer/catalog/README.md` (필드, 단계 형식, 순서) |
| 주간 점검 이슈를 보고 목록에 반영 | 아래 "주간 점검 반영" |
| 코드 수정 (생성기·CLI·웹 화면) | 아래 "구조" |

## 명령 (`installer/cli.js`)

모든 명령은 `--json` 이면 stdout 에 JSON 하나만 냅니다. 잘못된 입력은 종료 코드 2입니다.

```
node installer/cli.js list --json
    → { profiles, modes, items[] }  items: id, name, tier, type, line, what, use, profiles, flags, agents, needs, connector ...
node installer/cli.js recommend --dir <폴더> --goal "<한 문장 목표>" --for <에이전트> --json
    → { items[{id,name,why[]}], profiles, needsReason, overlaps, unsupported, catalogVersion }
node installer/cli.js install --ids a,b --for <에이전트> --scope user|project --json
    → 실행하지 않고 계획만: { dryRun: true, items, notAutomatic, next }
node installer/cli.js install --ids a,b --for <에이전트> --scope user|project --yes --json
    → 설치 후: { done[], failed[], skipped[{name,why}], next[], exitCode }  (설치 로그는 stderr)
```

- `--for`: `claude`, `codex`, `gemini`, `grok` 를 쉼표로. 기본 `auto` 는 이 컴퓨터에 있는 CLI.
- `install --yes` 는 로그인처럼 사람이 해야 하는 단계를 실행하지 않고 `next` 에 남깁니다. 사용자에게 그대로 전하세요.
- 설치는 몇 분 걸릴 수 있습니다. 타임아웃을 5분 이상 주세요.
- 실패가 하나라도 있으면 `exitCode` 가 1입니다. 나머지 항목은 계속 설치됩니다.

## 구조

```
installer/
  catalog/      원본 데이터 (items.json, rules.yaml, meta.json, released.json) ← 목록은 여기만 고침
  build.js      catalog/ 검사 → catalog.js 생성 (catalog.js 는 직접 고치지 않음)
  generator.js  선택 → bash / PowerShell 설치 스크립트 (웹 화면과 CLI 공용)
  cli.js        명령줄 도구
  index.html    웹 선택 화면, guide.html 항목 안내 페이지 (catalog.js 를 그대로 읽음)
  skills/setup/SKILL.md   에이전트용 세팅 절차 (/plugin-picker:setup)
  watch/        주간 점검: scan.js (후보·항목 건강·묶음 점검 → 이슈 본문), sources.json (검색어·문턱), README.md
  test/         node --test installer/test/*.test.js
.claude-plugin/marketplace.json, installer/.claude-plugin/plugin.json   플러그인 정의 (version 이 곧 툴킷 버전)
CHANGELOG.md   버전별 변경 내역 (맨 위 = plugin.json 버전)
.github/workflows/release.yml   버전이 main 에 들어오면 릴리스 v버전 자동 생성
.github/workflows/watch.yml     매주 일요일 「주간 점검」 이슈 (기록은 watch-data 브랜치)
.github/workflows/pages.yml     웹 화면을 GitHub Pages 로 배포 (main 에 화면 파일이 바뀌면)
.github/ISSUE_TEMPLATE/candidate.yml   SNS 등에서 본 도구를 남기는 「후보 제보」 양식
```

## 주간 점검 반영

매주 GitHub Actions 가 「주간 점검」 이슈를 올립니다 (자세한 건 `installer/watch/README.md`). 목록 반영도 주 단위입니다. 이슈가 올라온 뒤(또는 사람이 요청하면) 이렇게 합니다.

1. 최근 「주간 점검」 이슈 두 개(지난주 것은 닫혀 있음)와 열린 「후보 제보」 이슈를 읽습니다. `gh api 'repos/LeoJung617/agent_toolkit/issues?labels=주간 점검&state=all&per_page=5'`
2. 사람이 체크하거나 댓글로 고른 것을 먼저, 그다음 「검토 후보」 상위 3~5개를 봅니다. 고른 게 없으면 검증 결과와 제안만 보고하고 멈춥니다.
3. 후보마다 `installer/catalog/README.md` 「항목 추가·수정 순서」대로 검증합니다: README 에서 설치 명령 확인, 가능하면 실제 설치, 되는 에이전트(`agents`), 배지(`flags`), 기존 항목과 겹침(`overlaps`). 겹치면 추가가 아니라 교체를 제안합니다. 목록은 40개 안팎을 유지합니다.
4. 「정리 후보」와 「설치 안내가 바뀐 항목」은 저장소를 열어 확인하고 설치 단계를 고치거나 빼는 것을 제안합니다.
5. 「추천 묶음 점검」을 보고 묶음(`rules.yaml` `profiles`)과 추천 규칙(`signals`, `keywords`) 변경을 제안합니다. 묶음을 새로 만들거나 합치는 것은 사람이 정합니다.
6. 사람이 고른 것만 PR 로 올립니다 (아래 「지킬 것」). 반영한 이슈에는 PR 링크를 댓글로 남깁니다.

## 지킬 것

- 목록이나 동작을 바꾸면 `installer/.claude-plugin/plugin.json` 의 `version` 을 올리고, `CHANGELOG.md` 맨 위에 그 버전을 적고, `node installer/build.js` 를 실행합니다. 빠뜨리면 테스트가 실패합니다. 릴리스는 머지되면 GitHub Actions 가 자동으로 만들고, 웹 화면은 다시 게시합니다.
- 동작을 바꾸면 관련 문서(README, AGENTS.md, SKILL.md, catalog/README.md, CHANGELOG.md)를 같은 PR 에서 함께 고칩니다.
- 바꾼 뒤 `node --test installer/test/*.test.js` 가 모두 통과해야 합니다.
- 설치 대상은 터미널 AI 4종뿐입니다. 채팅 앱(Claude Desktop 채팅, claude.ai, ChatGPT, Gemini)의 자동 설정은 넣지 않습니다. 채팅 앱은 `guide.html` 의 커넥터 연결 안내만 합니다.
- 다른 서비스(외부 메모리·동기화)와 직접 연결하지 않습니다. 원본은 이 저장소 `installer/catalog/` 하나입니다.
- 웹 화면은 두 곳입니다. GitHub Pages(`.github/workflows/pages.yml`)는 머지되면 자동으로 배포되고, claude.ai 아티팩트는 다시 게시해야 합니다. Vercel 등 다른 배포는 없습니다.
