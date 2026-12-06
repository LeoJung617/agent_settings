---
name: sync
description: 2nd brain(self-assetizer)에 있는 세팅 기준(도구 목록, 추천 규칙)을 이 저장소의 세팅 카탈로그에 반영하고 PR을 만든다. "세팅 기준 동기화", "2nd brain이랑 카탈로그 맞춰줘", "plugin-picker sync" 같은 요청에 쓴다.
---

# 2nd brain → 세팅 카탈로그 동기화

원본은 **2nd brain** 입니다. 저장소 `installer/catalog/*.json` 은 사본이고, 웹 화면·CLI가 오프라인에서 쓰도록 둡니다. 기준을 바꿀 때는 2nd brain 쪽을 고치고 이 스킬로 저장소에 반영합니다.

도구: `agent_settings` 저장소의 `installer/sync.js` 와 `installer/build.js` (아래 `SYNC`, `BUILD`). 이 스킬 폴더의 `../../sync.js` 이기도 합니다.

## 1. 2nd brain 에서 읽기

1. `search_library` 로 `setup-catalog` 를 찾습니다. 결과가 잘리면 `setup-` 으로 시작하는 slug 를 모두 모읍니다.
2. 각 slug 를 `get_item` 으로 읽어, 받은 텍스트를 **그대로** 문자열 배열에 담아 임시 파일(예: `/tmp/brain.json`)로 저장합니다. 고치거나 요약하지 않습니다.
3. 항목이 하나도 없으면 아직 첫 등록 전입니다. 5번(첫 등록)으로 갑니다.

## 2. 비교

```
node SYNC apply /tmp/brain.json --dry-run
```

- 출력된 표(추가, 삭제, 수정, 검증됨으로 승격)를 사용자에게 보여 줍니다.
- 오류가 나면 반영하지 않습니다. 오류 내용(예: 지운 도구를 아직 가리키는 규칙)을 그대로 보여 주고, 2nd brain 쪽에서 무엇을 고쳐야 하는지 제안합니다.
- 바뀐 점이 없으면 그렇게 말하고 끝냅니다.

## 3. 반영과 PR

1. 저장소에서 새 브랜치를 만듭니다 (`sync/catalog-<날짜>`).
2. `node SYNC apply /tmp/brain.json` → `node BUILD` → `node --test installer/test/*.test.js`
3. 플러그인 내용이 바뀌었으면 `installer/.claude-plugin/plugin.json` 의 `version` 을 올립니다.
4. 커밋하고 PR 을 엽니다. 본문에 2번의 표를 넣습니다.

## 4. 저장소에만 있는 것

저장소에서 직접 고친 내용이 2nd brain 에 없으면(2번 표에서 "삭제"로 보이는 항목이 실제로는 저장소에서 새로 만든 것일 때), 덮어쓰기 전에 사용자에게 묻습니다: 2nd brain 에 올릴지, 저장소에서 지울지.

## 5. 첫 등록 · 2nd brain 에 올리기

```
node SYNC export                 # 전체
node SYNC export --only id1,id2  # 일부
```

- 출력 배열의 각 원소를 `save_learning` 한 번씩으로 저장합니다 (필드 이름이 그대로 맞습니다).
- 2nd brain 에 쓰는 일이므로 **몇 건을 올릴지 먼저 알리고 확인을 받습니다.**
- 새로 올린 항목은 candidate 로 들어갑니다. 써 보고 효과가 확인되면 2nd brain 쪽에서 승격합니다.

## 6. 세팅 결과 되돌려 주기

`/plugin-picker:setup` 으로 설치한 뒤 사용자가 효과를 확인한 조합, 또는 반복되는 설치 실패의 원인과 해결은 `save_learning` 으로 남깁니다 (`tags` 에 `setup-catalog` 와 항목 id). 확인되지 않은 것은 남기지 않습니다.
