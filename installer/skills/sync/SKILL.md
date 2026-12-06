---
name: sync
description: 무닌(2nd brain)의 기준(wings)을 이 저장소에 가져오고, 무닌에서 자산이 된 도구 제안을 도구 목록 PR로 올리고, 머지된 목록을 무닌에 resource 기록으로 올린다. "세팅 기준 동기화", "무닌이랑 맞춰줘", "plugin-picker sync" 같은 요청에 쓴다.
---

# 무닌 ↔ 세팅 도구 동기화

나눠 맡는 것:

| 무엇 | 원본 | 이 저장소에서 |
| --- | --- | --- |
| 기준: 자원 종류, 배지, core/pick, 추천 규칙, 기록 형식 | 무닌 저장소 `standards/wings/wings.yaml` | `installer/standards/wings.yaml` 은 사본. 직접 고치지 않음 |
| 도구 목록: 무엇을, 어떻게 설치하는지 | 이 저장소 `installer/catalog/items.json` | PR 로 고침 |
| 사용 결과: 잘 맞은 조합, 실패 원인 | 무닌 기록 (loadout, feedback) | `/plugin-picker:setup` 이 남김 |

`installer/standards/draft-*.json` 은 wings 에 아직 없는 작업 영역·추천 규칙의 임시 초안입니다. 새 규칙을 여기서 정하지 않습니다. 바꾸고 싶으면 무닌 기준에 제안합니다. wings 에 `profiles`, `recommend` 가 생기면 빌드가 자동으로 그쪽을 쓰고, 초안 파일은 PR 로 지웁니다.

도구: `installer/sync.js` (아래 `SYNC`), `installer/build.js` (`BUILD`). 이 스킬 폴더의 `../../` 아래에 있습니다.

## 1. 무닌 기준 가져오기

1. 무닌 저장소의 최신 `standards/wings/wings.yaml` 과 그 커밋을 받습니다 (예: `gh api repos/LeoJung617/muninn/contents/standards/wings/wings.yaml` 의 내용을 base64 디코드해 `/tmp/wings.yaml` 로, 커밋은 `gh api 'repos/LeoJung617/muninn/commits?path=standards/wings/wings.yaml&per_page=1' --jq '.[0].sha'`).
2. `node SYNC wings /tmp/wings.yaml <커밋>`
   - 도구 목록이 새 기준을 어기면(없어진 배지, 모르는 자원 종류 등) 바꾸지 않고 어긴 곳을 보여 줍니다. 도구 목록을 고치는 PR 에 함께 넣습니다.
   - 모르는 wings 버전이면 도구 코드(`build.js` 의 `WINGS_VERSIONS`)를 먼저 고쳐야 한다고 알립니다.

## 2. 무닌의 도구 제안 읽기

1. 무닌 `ask` 로 `setup-catalog` 와 도구 이름을 찾아 resource 기록을 모으고(후보 포함 옵션을 켭니다), 각 id 를 `get` 으로 읽어 받은 텍스트를 **그대로** 문자열 배열에 담아 `/tmp/muninn.json` 으로 저장합니다.
2. `node SYNC propose /tmp/muninn.json`
   - **자산(asset)** 인 기록의 추가·수정과 "검증됨 표시" 만 제안합니다.
   - 후보는 "아직 후보" 목록으로만 보여 줍니다. 사용자가 원하면 `--include-candidates`.
   - 무닌에 없는 도구는 지우지 않습니다. 도구 삭제는 이 저장소에서 PR 로 합니다.
   - 제안이 기준을 어기면 쓰지 않고 오류를 보여 줍니다.

## 3. PR

1. 새 브랜치 (`sync/muninn-<날짜>`).
2. 필요한 것만: `node SYNC wings ...`, `node SYNC propose /tmp/muninn.json --write` → `node BUILD` → `node --test installer/test/*.test.js`
3. 플러그인 내용이 바뀌었으면 `installer/.claude-plugin/plugin.json` 의 `version` 을 올립니다.
4. PR 본문: 기준 변경(wings 커밋), 제안 표(무닌 기록 id 포함), 후보 목록. 머지는 사람이 리뷰 후 합니다.

## 4. 머지 뒤: 무닌에 도구 기록 올리기

```
node SYNC export --only id1,id2     # 바뀐 도구만
```

- 출력은 무닌 `record` 도구의 `records` 배열에 그대로 넣을 수 있는 resource 기록입니다. `body.ref` 가 이 저장소 원본을 가리킵니다.
- 무닌에 쓰는 일이므로 **몇 건을 올릴지 먼저 알리고 확인을 받습니다.**
- 이미 무닌에 있는 기록은 무닌 쪽에서 원본 링크로 관리합니다. 같은 도구를 새 기록으로 거듭 올리지 말고, 무닌이 같은 것으로 묶는지 확인합니다.
