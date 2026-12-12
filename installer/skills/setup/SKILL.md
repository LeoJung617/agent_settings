---
name: setup
description: 지금 프로젝트의 목적과 코드를 보고 플러그인·스킬·MCP(카탈로그)를 골라 지금 쓰는 AI 에이전트(Claude Code, Codex, Gemini CLI, Grok Build)에 설치한다. "이 프로젝트에 맞게 세팅해줘", "필요한 플러그인 깔아줘", "에이전트 세팅", "원클릭 세팅" 같은 요청에 쓴다.
---

# 프로젝트 맞춤 에이전트 세팅

Claude Code, Codex(OpenAI), Gemini CLI(Google), Grok Build(xAI) 어디서 불려도 같은 순서로 합니다.

## 0. 도구 찾기와 나 확인

- 도구는 `cli.js` 입니다. Node.js 만 있으면 되고 다른 의존성은 없습니다. 아래에서 `CLI` 는 그 파일의 절대 경로입니다.
  - 이 스킬 폴더의 `../../cli.js` 가 있으면 그것을 씁니다 (Claude Code·Codex·Grok Build 에 플러그인으로 설치한 경우).
  - 없으면 (Gemini CLI 처럼 스킬만 설치한 경우) 도구를 받아 둡니다. 있으면 최신으로 맞춥니다:
    `git clone --depth 1 https://github.com/LeoJung617/agent_settings ~/.agent-settings` (이미 있으면 `git -C ~/.agent-settings pull --ff-only`). 그 뒤 `CLI` 는 `~/.agent-settings/installer/cli.js`.
- `ME` 는 지금 이 스킬을 실행하는 에이전트입니다: Claude Code 면 `claude`, Codex 면 `codex`, Gemini CLI 면 `gemini`, Grok Build 면 `grok`. 사용자가 다른 에이전트에도 같이 깔아 달라고 하면 쉼표로 더합니다 (예: `--for codex,claude`). 아래 명령에는 항상 `--for ME` 를 붙입니다.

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
- 추천 순서는 이 도구의 기준(`catalog/rules.yaml` `recommend_rule`)대로 **1) 무닌 경험 2) 프로젝트 파일 신호(signals) 3) 목표 키워드(keywords)** 입니다. 경험과 부딪히면 경험이 이깁니다. `recommend` 결과의 `profiles` 는 작업 영역, `modes` 는 겹쳐 켜는 방식(예: 비용 절약)입니다.
- `recommend` 결과의 `needsReason` 에 작업 영역(예: reverse)이 있으면 그 영역 항목을 넣기 전에 사용자에게 이유를 묻고, 이유를 loadout 기록의 `fit` 에 남깁니다.
- 무닌(2nd brain)에 연결돼 있으면(`muninn` MCP 의 `ask`, `get` 도구, 예전 이름은 self-assetizer) `recommend_rule` 을 따릅니다: `ask` 로 이 프로젝트 목적과 비슷한 일을 물어 **자산(asset)인 resource 를 먼저**, 그리고 **같은 fit 에서 결과가 좋았던 loadout** 을 우선합니다. 카탈로그에 없는 자원을 무닌이 권하면 설치하지 말고 "카탈로그에 없는 제안" 으로 따로 보여 줍니다.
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
node CLI install --ids <기본 장비 id들> --for ME --scope user --yes
node CLI install --ids <프로젝트용 id들> --for ME --scope project --yes      # 프로젝트 폴더에서 실행
```

- Claude Desktop 채팅에도 MCP를 붙이고 싶다고 하면 `--desktop` 을 더합니다 (Windows, macOS).
- 플러그인은 에이전트마다 이렇게 들어갑니다. Claude Code: 플러그인. Codex: 같은 Claude 마켓플레이스를 Codex 플러그인으로. Grok Build: 같은 플러그인을 `grok plugin install --trust` 로. Gemini CLI: Gemini 확장이 있으면 확장, 없으면 그 저장소의 스킬만 (훅·명령은 빠짐).
- `install` 은 에이전트 모드로 돌아가서, 로그인·대화형 단계는 실행하지 않고 끝에 "터미널에서 직접 실행" 으로 알려 줍니다.
- 명령이 오래 걸릴 수 있으니 타임아웃을 넉넉히 줍니다 (5분 이상).
- 실패한 항목은 출력의 오류를 읽고 원인(도구 없음, 네트워크, 이름 변경 등)을 한 줄로 정리합니다. 같은 명령을 무작정 반복하지 않습니다.

## 5. 보고

- 설치된 것, 실패한 것과 이유, 건너뛴 것.
- 사용자가 직접 할 일: 로그인 명령, 에이전트 재시작 (Claude Code 는 `/reload-plugins` 도 됨, Codex·Gemini CLI·Grok Build 는 새 세션), Desktop 앱 재시작. 출력의 "다음에 할 일" 을 그대로 옮깁니다.
- 각 항목을 어떻게 쓰는지 한 줄씩 (`list` 의 `use`).

## 6. 무닌에 남기기 (무닌에 연결돼 있을 때)

무닌과 맞추는 것은 이 기록의 모양 하나입니다 (`list --json` 이 아니라 `catalog/rules.yaml` 의 `muninn_report`). 무닌이 기록 형식을 바꾸면 여기와 그 값만 고칩니다. 비밀값은 넣지 않습니다.

- `record` 한 번: `kind: "loadout"`, `title` (예: "<프로젝트> 장비 세트"), `summary`, `project`, `area: <고른 작업 영역의 area 첫 값>`, `about: ["project:<프로젝트>", "tool:<설치한 자원 id>", ...]`, `visibility: "private"`,
  `body: { items: [설치한 자원 — 무닌 기록 id 를 알면 id, 모르면 "<type>:<id>" (type 은 list --json 의 type)], fit: "<1번의 한 문장 목적>", profile: "<recommend 의 작업 영역 id>", modes: [<recommend 의 modes, 없으면 빈 배열>], result: "<어느 에이전트(ME)에 설치했는지, 설치 결과와 실패 이유>" }`
  - `area` 는 **`profile` 로 고른 작업 영역의 `area` 첫 값**입니다. `recommend --json` 결과의 `area` 를 쓰고, 작업 영역을 바꿨으면 `list --json` 의 `profiles[].area[0]` 을 씁니다. 값을 직접 지어내지 않습니다 (예전처럼 `"making"` 고정 금지).
  - `recommend` 가 작업 영역을 못 찾았으면(`area: null`) 1번 목적에 가장 맞는 작업 영역 하나를 `list --json` 의 `profiles` 에서 골라 `profile` 과 `area` 를 함께 정합니다.
- 무닌 자산을 보고 고른 것이 있으면, 사용자가 써 보고 말해 준 뒤에 `feedback` (`worked` / `failed` / `corrected`, 사용자가 말했으면 `by: "human"`).
- 계획된 일로 시작한 세팅이면 끝난 뒤 `report` (결과와 지표).
