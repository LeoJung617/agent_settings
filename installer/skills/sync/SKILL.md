---
name: sync
description: 2nd brain(self-assetizer)에 쌓인 세팅 제안 중 검증된(proven) 것을 골라 이 저장소의 세팅 카탈로그에 반영하는 PR을 만들고, 머지된 기준을 2nd brain에 참고본으로 올린다. "세팅 기준 동기화", "2nd brain 제안 반영", "plugin-picker sync" 같은 요청에 쓴다.
---

# 2nd brain 제안 → 세팅 카탈로그 (원본은 git)

원본은 **이 저장소**의 `installer/catalog/*.json` 입니다. 이력, PR 리뷰, 데이터 검사, 실제 삭제는 git 에서 합니다.
2nd brain 은 제안과 경험(잘 맞은 조합, 설치 실패 원인)이 쌓이는 곳입니다. 그중 **proven** 이 된 것만 PR 로 저장소에 제안하고, 받을지는 PR 리뷰에서 정합니다.

도구: `agent_settings` 저장소의 `installer/sync.js` 와 `installer/build.js` (아래 `SYNC`, `BUILD`). 이 스킬 폴더의 `../../sync.js` 이기도 합니다.

## 1. 2nd brain 에서 읽기

1. `search_library` 로 `setup-catalog` 를 찾습니다. 결과가 잘리면 `setup-` 으로 시작하는 slug 를 모두 모읍니다.
2. 각 slug 를 `get_item` 으로 읽어, 받은 텍스트를 **그대로** 문자열 배열에 담아 임시 파일(예: `/tmp/brain.json`)로 저장합니다. 고치거나 요약하지 않습니다.
3. `json setup-catalog` 블록이 없는 세팅 관련 항목(경험, 조합 후기, 실패 원인)은 따로 모아 둡니다. 4번 PR 본문의 "참고" 에 씁니다.

## 2. 비교

```
node SYNC propose /tmp/brain.json
```

- proven 항목의 **추가·수정**과 "검증됨 표시"만 제안 표에 나옵니다.
- candidate 는 "아직 후보라 제안하지 않은 것" 으로만 보여 줍니다. 사용자가 원하면 `--include-candidates` 로 함께 제안할 수 있습니다.
- 2nd brain 에 없는 항목은 지우지 않습니다. 삭제는 저장소에서 직접 PR 로 합니다.
- 오류가 나면 쓰지 않습니다. 오류 내용을 보여 주고 2nd brain 쪽 제안에서 무엇을 고쳐야 하는지 말합니다.
- 제안할 것이 없으면 그렇게 말하고 끝냅니다.

## 3. PR

1. 새 브랜치를 만듭니다 (`sync/catalog-<날짜>`).
2. `node SYNC propose /tmp/brain.json --write` → `node BUILD` → `node --test installer/test/*.test.js`
3. 플러그인 내용이 바뀌었으면 `installer/.claude-plugin/plugin.json` 의 `version` 을 올립니다.
4. 커밋하고 PR 을 엽니다. 본문에 2번의 표, 각 제안의 2nd brain slug 와 근거(evidence), 1-3의 참고 항목을 넣습니다.
5. 머지는 사람이 리뷰 후 합니다.

## 4. 머지 뒤: 2nd brain 참고본 갱신

카탈로그가 바뀐 PR 이 머지되면, 바뀐 항목만 2nd brain 에 다시 올려 참고본을 맞춥니다.

```
node SYNC export --only id1,id2     # 바뀐 도구
node SYNC export                    # 규칙까지 전부 (규칙이 바뀌었을 때)
```

- 출력 배열의 각 원소를 `save_learning` 한 번씩으로 저장합니다 (필드 이름이 그대로 맞습니다).
- 2nd brain 에 쓰는 일이므로 **몇 건을 올릴지 먼저 알리고 확인을 받습니다.**
- 저장소에서 지운 도구는 2nd brain 에서 지울 수 없으니, 그 항목 제목이나 본문에 "저장소에서 제외됨" 을 남기는 것을 사용자에게 제안합니다.

## 5. 세팅 결과 되돌려 주기

`/plugin-picker:setup` 으로 설치한 뒤 사용자가 효과를 확인한 조합, 또는 반복되는 설치 실패의 원인과 해결은 `save_learning` 으로 남깁니다 (`tags` 에 `setup-catalog` 와 항목 id). 확인되지 않은 것은 남기지 않습니다. 기준을 바꾸자는 제안이면 해당 `setup-<id>` 항목의 블록을 고친 형태로 남깁니다.
