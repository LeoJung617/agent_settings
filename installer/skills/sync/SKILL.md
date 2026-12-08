---
name: sync
description: 무닌(2nd brain)이 정한 기준(wings.yaml)과 도구 목록(tools.json)을 이 저장소로 가져와 검사하고 반영한다. "세팅 기준 동기화", "무닌이랑 맞춰줘", "plugin-picker sync" 같은 요청에 쓴다. 매일 예약 작업도 이 순서를 따른다.
---

# 무닌 → 세팅 도구 동기화 (가져오기만)

**무닌이 모든 것의 원본입니다.** 이 저장소에서는 기준도 도구 목록도 고치지 않습니다.
바꾸고 싶은 것이 있으면 무닌에 요청하고, 여기서는 가져와 반영만 합니다.

| 무엇 | 원본 (무닌 저장소 LeoJung617/muninn) | 이 저장소 사본 |
| --- | --- | --- |
| 기준: 자원 종류, 배지, core/pick, 역할·모델·엔진, 기록 형식 | `standards/wings/wings.yaml` | `installer/standards/wings.yaml` |
| 이 서비스 기준: 작업 영역, 모드, 추천 규칙 (wings v4 부터 wings 에서 분리) | `standards/services/agent_settings.yaml` | `installer/standards/agent_settings.yaml` |
| 도구 목록: 무엇을, 어떻게 설치하는지 | `standards/wings/tools.json` (`muninn.wings.tools` v2) | `installer/standards/tools.json` |
| 사용 결과 | 무닌 기록 (loadout, feedback) | `/plugin-picker:setup` 이 남김 |

화면(index.html)과 설치 스크립트 생성기는 데이터만 읽으므로, 도구가 늘거나 줄어도 코드 수정은 필요 없습니다.
`tools.json` 이 아직 무닌에 없으면 예전 `installer/catalog/items.json` + `meta.json` 을 씁니다. 한 번 무닌 목록을 받으면 이 두 파일은 지워집니다.

도구: `installer/sync.js` (아래 `SYNC`), `installer/build.js` (`BUILD`).

## 순서

1. 무닌 저장소를 받습니다: 세션에 붙어 있으면 그 폴더, 아니면 `git clone --depth 1 https://github.com/LeoJung617/muninn /tmp/muninn`. 커밋은 `git -C /tmp/muninn rev-parse HEAD`.
2. `node SYNC pull /tmp/muninn --commit <커밋>`
   - "바뀐 점 없음" 이면 끝입니다. 아무것도 커밋하지 않습니다.
   - 검사 실패(모르는 배지·자원 종류, 없는 작업 영역, 모르는 wings/tools 버전 등)면 **아무것도 쓰지 않습니다.** 오류를 그대로 보고합니다. 무닌 쪽 데이터 문제면 무닌에 고쳐 달라고 할 내용을, 이 저장소가 새 버전을 모르는 것이면(`WINGS_VERSIONS`, `SERVICE_VERSIONS`, `TOOLS_VERSIONS`) 코드 수정이 필요하다고 알립니다.
   - 한 번 받은 `tools.json` 이 무닌에서 사라지면 실수로 보고 멈춥니다.
3. `node BUILD` → `node --test installer/test/*.test.js`
4. `installer/.claude-plugin/plugin.json` 의 `version` 패치 번호를 올립니다.
5. 새 브랜치 `claude/muninn-sync-<날짜>` 에 커밋하고 PR. 본문에 무닌 커밋과 2번 출력(추가/수정/삭제 표)을 넣습니다. 테스트가 통과하면 머지합니다 (Leo 지시).
6. 웹 화면 아티팩트를 다시 게시합니다: `installer/index.html`, `installer/catalog.js`, `installer/generator.js` (slug `585165f3-c297-4572-8258-8c1806086ad4`).

## 처음 한 번: 무닌으로 목록 옮기기

`node SYNC export-tools > tools.json` 의 출력을 무닌 저장소 `standards/wings/tools.json` 으로 넣습니다 (무닌 쪽 작업). 이후 목록 수정은 무닌에서만 합니다.
