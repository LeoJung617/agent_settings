# 일하는 방식과 복구 순서

이 저장소가 Agent Toolkit 의 **전부**입니다. 코드, 목록, 기준, 결정, 일하는 방식이 모두 여기 있습니다. Claude Code·Claude Desktop 이 없어지거나 다른 에이전트(Codex, Gemini CLI, Grok Build 등)로 옮겨도, 이 저장소만 받으면 같은 체계로 이어 갑니다. 에이전트는 `AGENTS.md` → 이 파일 → `docs/DECISIONS.md` 순서로 읽습니다.

## 다시 시작할 때 (새 컴퓨터, 새 에이전트)

1. `git clone https://github.com/LeoJung617/agent_toolkit` 후 이 폴더에서 에이전트를 엽니다. Node.js 만 있으면 됩니다.
2. 에이전트에게 "AGENTS.md, docs/WORKFLOW.md, docs/DECISIONS.md 를 읽고 이어서 하자" 라고 합니다.
3. `node --test installer/test/*.test.js` 가 모두 통과하면 정상입니다.
4. 웹 화면이 필요하면 `installer/index.html` 을 브라우저로 바로 열어도 됩니다 (파일만으로 동작). 공개 주소는 claude.ai 아티팩트라 Claude 계정에 묶여 있습니다. Claude 를 떠나면 다른 곳에 올려야 하는데, 어디에 둘지는 Leo 가 정합니다 (`DECISIONS.md` 의 배포 결정 참고).

## 요청을 받으면

- **관련 문서를 같이 고칩니다.** 동작이 바뀌면 README(사람용), AGENTS.md·`installer/skills/setup/SKILL.md`(에이전트용), `installer/catalog/README.md`(항목 규칙), CHANGELOG.md 중 해당하는 것을 한 PR 에서 함께 고칩니다. 결정이 생기면 `docs/DECISIONS.md` 에 한 줄 더합니다.
- **목록(`installer/catalog/`)만 고칩니다.** `catalog.js` 는 `node installer/build.js` 가 만듭니다.
- **새 도구는 그 저장소 README 로 명령을 확인합니다.** 소개 글·블로그는 믿지 않습니다.

## 버전과 공개 (세 곳을 함께)

목록이나 동작이 바뀌어 머지할 때마다:

1. `installer/.claude-plugin/plugin.json` 의 `version` 을 올립니다 (기준은 CHANGELOG.md 머리말).
2. `CHANGELOG.md` 맨 위에 `## 버전 — YYYY-MM-DD` 와 추가·변경·삭제를 적습니다.
3. `node installer/build.js` → `node --test installer/test/*.test.js`. 버전이나 변경 내역을 빠뜨리면 테스트가 실패합니다.
4. PR 을 열고, 테스트가 통과하면 머지합니다 (Leo 의 상시 지시: 에이전트가 연 PR 은 테스트 통과 후 직접 머지).
5. GitHub 릴리스 `v버전` 을 만들고 본문에 CHANGELOG 의 그 버전 내용을 붙입니다.
6. 웹 화면(아래)을 다시 게시합니다. 화면 위쪽에 버전·날짜·변경 내역 링크가 자동으로 나옵니다.

문서만 바뀐 PR 은 버전을 올리지 않고 머지만 합니다.

## 웹 화면 게시

- 공개 주소: https://claude.ai/artifact/BuYNkwMpS4RasfExqTVTgP (claude.ai 아티팩트, 공개). Vercel 등 다른 배포는 하지 않습니다.
- 머지만으로는 바뀌지 않습니다. `installer/` 의 `index.html`, `guide.html`, `catalog.js`, `generator.js` 넷을 그 아티팩트에 다시 올립니다 (Claude 의 아티팩트 도구, 아티팩트 소유자 계정 필요).

## 프로젝트 문서 (플레이북)

큰 작업은 세팅 → 정의 → 조사 → 설계 → 만들기·검증 → 회고 순서로 하고, 문서는 `docs/project/` 의 계획서(PLAN.md)·조사서(STUDY.md)·설계서(DESIGN.md)·진행표(PROGRESS.md) 넷입니다. 이 저장소가 원본이고, 드라이브 등에 둔 것은 사본이라 거기서 고치지 않습니다. 아직 만든 문서는 없습니다 (작은 개선은 PR 과 CHANGELOG 로 충분).

## 지킬 것

`AGENTS.md` 의 「지킬 것」과 `docs/DECISIONS.md` 의 결정을 따릅니다. 결정을 뒤집을 때는 Leo 에게 묻고, 뒤집으면 DECISIONS.md 에 새 줄로 남깁니다 (옛 줄은 지우지 않음).
