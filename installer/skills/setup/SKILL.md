---
name: setup
description: 지금 프로젝트의 목적과 코드를 보고 플러그인·스킬·MCP(카탈로그)를 골라 지금 쓰는 AI 에이전트(Claude Code, Codex, Gemini CLI, Grok Build)에 설치한다. "이 프로젝트에 맞게 세팅해줘", "필요한 플러그인 깔아줘", "에이전트 세팅", "원클릭 세팅", "세팅 도구에 뭐 들어 있어?", "「항목 이름」 설치해줘" 같은 요청에 쓴다.
---

# 프로젝트 맞춤 에이전트 세팅

Claude Code, Codex(OpenAI), Gemini CLI(Google), Grok Build(xAI) 어디서 불려도 같은 순서로 합니다.

## 0. 도구 찾기와 나 확인

- 도구는 `cli.js` 입니다. Node.js 만 있으면 되고 다른 의존성은 없습니다. 아래에서 `CLI` 는 그 파일의 절대 경로입니다.
  - 이 스킬 폴더의 `../../cli.js` 가 있으면 그것을 씁니다 (Claude Code·Codex·Grok Build 에 플러그인으로 설치한 경우).
  - 없으면 (Gemini CLI 처럼 스킬만 설치한 경우) 도구를 받아 둡니다. 있으면 최신으로 맞춥니다:
    `git clone --depth 1 https://github.com/LeoJung617/agent_settings ~/.agent-settings` (이미 있으면 `git -C ~/.agent-settings pull --ff-only`). 그 뒤 `CLI` 는 `~/.agent-settings/installer/cli.js`.
- `ME` 는 지금 이 스킬을 실행하는 에이전트입니다: Claude Code 면 `claude`, Codex 면 `codex`, Gemini CLI 면 `gemini`, Grok Build 면 `grok`. 사용자가 다른 에이전트에도 같이 깔아 달라고 하면 쉼표로 더합니다 (예: `--for codex,claude`). 아래 명령에는 항상 `--for ME` 를 붙입니다.

## 요청에 따라 건너뛰기

- 목록만 묻는 경우 ("뭐가 들어 있어?", "어떤 걸 깔 수 있어?"): `node CLI list --json` 을 읽고 종류(플러그인·스킬·MCP 등)별로 이름과 한 줄 설명을 보여 줍니다. 설치는 하지 않습니다. 전체 목록 웹 페이지는 `installer/guide.html` 입니다.
- 항목 이름을 콕 집은 경우 ("「Playwright MCP」 설치해줘"): `list` 에서 그 항목 id 를 찾아 1·2단계를 건너뛰고 3단계(확인)부터 합니다. 이름이 목록에 없으면 비슷한 항목을 알려 주고, 목록에 없는 것은 설치하지 않습니다.

## 1. 목적 파악

- 사용자가 말한 목표가 있으면 그대로 씁니다. 없으면 README, CLAUDE.md, package.json 등을 훑고 이 프로젝트가 무엇을 하는지 한 문장으로 정리합니다. 그래도 모호하면 한 번만 물어봅니다.

## 2. 추천 받기

```
node CLI recommend --dir <프로젝트 폴더> --goal "<한 문장 목표>" --for ME --json
node CLI list --json
```

- `recommend` 는 파일 구성과 키워드로 기본 추천을 근거와 함께 줍니다.
- `list` 의 `what`, `flags`, `profiles` 를 읽고 **직접 판단해서** 더하거나 뺍니다. 추천기는 단순 규칙이라 목적을 다 알지 못합니다.
- 항목의 `agents` 가 있으면 그 에이전트에서만 됩니다. `recommend` 의 `unsupported` 는 `ME` 에서 못 써서 뺀 항목입니다. 사용자에게 한 줄로 알립니다.
- 추천 순서는 **1) 프로젝트 파일 신호(signals) 2) 목표 키워드(keywords)** 입니다 (`catalog/rules.yaml` `recommend`). `recommend` 결과의 `profiles` 는 작업 영역, `modes` 는 겹쳐 켜는 방식(예: 비용 절약)입니다.
- `recommend` 결과의 `needsReason` 에 작업 영역(예: reverse)이 있으면 그 영역 항목을 넣기 전에 사용자에게 이유를 묻고, 이유를 5번 보고에 남깁니다.
- 판단 원칙
  - 기본 장비(`tier: core`) 3개는 특별한 이유가 없으면 넣습니다.
  - 배지 중 `hooks`, `paid`, `terms`, `server`, `remote` 가 있는 항목은 목적에 분명히 필요할 때만 넣고, 넣으면 이유를 말합니다.
  - 역할이 겹치는 조합은 피합니다. 목록은 `recommend` 결과의 `overlaps` 에 있습니다.
  - 적게 시작합니다. 목적과 직접 관련 없는 항목은 넣지 않습니다.

## 3. 확인 받기

표로 보여 줍니다: 항목, 하는 일(한 줄), 왜 이 프로젝트에 필요한지, 주의 배지. 그리고 범위를 제안합니다.

- 기본 장비 → `--scope user` (모든 프로젝트에 적용)
- 이 프로젝트에만 필요한 것 → `--scope project` (프로젝트 폴더의 설정에 기록되어 협업자와 공유됨)
- Codex 는 플러그인·MCP를 프로젝트별로 나누지 못해 항상 사용자 범위로 들어갑니다. Gemini CLI 확장, Grok Build 플러그인도 사용자 범위입니다. 스킬과 (Gemini·Grok 의) MCP 는 프로젝트 범위가 됩니다.

사용자가 "알아서 다 해" 라고 했으면 확인 없이 진행하되, 위 표는 결과 보고에 넣습니다.

## 4. 설치

```
node CLI install --ids <기본 장비 id들> --for ME --scope user --yes --json
node CLI install --ids <프로젝트용 id들> --for ME --scope project --yes --json      # 프로젝트 폴더에서 실행
```

- `--json` 이면 stdout 에 결과 JSON 하나만 나옵니다: `done`(완료), `failed`(실패), `skipped`(`name`, `why`), `next`(사용자가 할 일), `exitCode`. 설치 로그는 stderr 로 가니 실패 원인은 거기서 찾습니다.
- `--yes` 를 빼면 실행하지 않고 계획(`dryRun: true`, `items`, `notAutomatic`)만 줍니다. 3단계 표를 만들 때 써도 됩니다.

- 설치 대상은 터미널 AI 4종뿐입니다. Claude Desktop 채팅·claude.ai·ChatGPT·Gemini 같은 채팅 앱에서도 쓰고 싶다고 하면 설치하지 말고, `list` 의 `connector` 주소가 있는 항목만 앱 설정의 커넥터 화면에 그 주소를 넣으라고 안내합니다 (방법: `installer/guide.html` 의 「채팅 앱에서 쓰려면」). Desktop 앱의 Code 탭은 Claude Code 와 같은 설정이라 따로 할 일이 없습니다.
- 플러그인은 에이전트마다 이렇게 들어갑니다. Claude Code: 플러그인. Codex: 같은 Claude 마켓플레이스를 Codex 플러그인으로. Grok Build: 같은 플러그인을 `grok plugin install --trust` 로. Gemini CLI: Gemini 확장이 있으면 확장, 없으면 그 저장소의 스킬만 (훅·명령은 빠짐).
- `install` 은 에이전트 모드로 돌아가서, 로그인·대화형 단계는 실행하지 않고 끝에 "터미널에서 직접 실행" 으로 알려 줍니다.
- 명령이 오래 걸릴 수 있으니 타임아웃을 넉넉히 줍니다 (5분 이상).
- 실패한 항목은 출력의 오류를 읽고 원인(도구 없음, 네트워크, 이름 변경 등)을 한 줄로 정리합니다. 같은 명령을 무작정 반복하지 않습니다.

## 5. 보고

- 설치된 것, 실패한 것과 이유, 건너뛴 것.
- 사용자가 직접 할 일: 로그인 명령, 에이전트 재시작 (Claude Code 는 `/reload-plugins` 도 됨, Codex·Gemini CLI·Grok Build 는 새 세션). 결과 JSON 의 `next` 를 그대로 옮깁니다.
- 각 항목을 어떻게 쓰는지 한 줄씩 (`list` 의 `use`).
