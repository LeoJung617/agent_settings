---
name: setup
description: 지금 프로젝트의 목적과 코드를 보고 Claude Code 플러그인·스킬·MCP(34개 카탈로그)를 골라 설치한다. "이 프로젝트에 맞게 세팅해줘", "필요한 플러그인 깔아줘", "클로드 세팅", "원클릭 세팅" 같은 요청에 쓴다.
---

# 프로젝트 맞춤 Claude 세팅

이 스킬 폴더의 `../../cli.js` 가 도구입니다. 아래에서 `CLI` 는 그 파일의 절대 경로를 뜻합니다 (예: `node "<이 스킬 폴더>/../../cli.js"`). Node.js 만 있으면 되고 다른 의존성은 없습니다.

## 1. 목적 파악

- 사용자가 말한 목표가 있으면 그대로 씁니다. 없으면 README, CLAUDE.md, package.json 등을 훑고 이 프로젝트가 무엇을 하는지 한 문장으로 정리합니다. 그래도 모호하면 한 번만 물어봅니다.

## 2. 추천 받기

```
node CLI recommend --dir <프로젝트 폴더> --goal "<한 문장 목표>" --json
node CLI list --json
```

- `recommend` 는 파일 구성과 키워드로 기본 추천을 근거와 함께 줍니다.
- `list` 의 `what`, `flags`, `profiles` 를 읽고 **직접 판단해서** 더하거나 뺍니다. 추천기는 단순 규칙이라 목적을 다 알지 못합니다.
- 2nd brain(self-assetizer 커넥터, `get_guides` 도구)에 접근할 수 있으면 프로젝트에 맞는 도메인과 `common` 으로 `get_guides` 를 불러, 세팅 관련 항목(kind: mcp, skill, config)을 카탈로그보다 우선해 반영합니다. proven 은 그대로 따르고, candidate 는 근거가 맞을 때만 씁니다. 카탈로그에 없는 항목이면 설치 명령을 2nd brain 내용에서 그대로 가져오고, 지어내지 않습니다.
- 판단 원칙
  - 공통 필수(`tier: core`) 3개는 특별한 이유가 없으면 넣습니다.
  - `hooks`, `paid`, `terms`, `server`, `remote` 배지가 있는 항목은 목적에 분명히 필요할 때만 넣고, 넣으면 이유를 말합니다.
  - 역할이 겹치는 조합은 피합니다. 목록은 `recommend` 결과의 `overlaps` 와 카탈로그의 `catalog/rules.json` 에 있습니다.
  - 적게 시작합니다. 목적과 직접 관련 없는 항목은 넣지 않습니다.

## 3. 확인 받기

표로 보여 줍니다: 항목, 하는 일(한 줄), 왜 이 프로젝트에 필요한지, 주의 배지. 그리고 범위를 제안합니다.

- 공통 필수 → `--scope user` (모든 프로젝트에 적용)
- 이 프로젝트에만 필요한 것 → `--scope project` (`.claude/settings.json` 에 기록되어 협업자와 공유됨)

사용자가 "알아서 다 해" 라고 했으면 확인 없이 진행하되, 위 표는 결과 보고에 넣습니다.

## 4. 설치

```
node CLI install --ids <공통 필수 id들> --scope user --yes
node CLI install --ids <프로젝트용 id들> --scope project --yes      # 프로젝트 폴더에서 실행
```

- Claude Desktop 채팅에도 MCP를 붙이고 싶다고 하면 `--desktop` 을 더합니다 (Windows, macOS).
- `install` 은 에이전트 모드로 돌아가서, 로그인·대화형 단계는 실행하지 않고 끝에 "터미널에서 직접 실행" 으로 알려 줍니다.
- 명령이 오래 걸릴 수 있으니 타임아웃을 넉넉히 줍니다 (5분 이상).
- 실패한 항목은 출력의 오류를 읽고 원인(도구 없음, 네트워크, 이름 변경 등)을 한 줄로 정리합니다. 같은 명령을 무작정 반복하지 않습니다.

## 5. 보고

- 설치된 것, 실패한 것과 이유, 건너뛴 것.
- 사용자가 직접 할 일: 로그인 명령, `/reload-plugins` 또는 Claude Code 재시작, Desktop 앱 재시작.
- 각 항목을 어떻게 쓰는지 한 줄씩 (`list` 의 `use`).
