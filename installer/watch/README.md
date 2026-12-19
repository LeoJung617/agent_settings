# 주간 점검 (`installer/watch/`)

새로 뜨는 에이전트 도구와 지금 목록의 상태를 매주 GitHub 에서 모아 **「주간 점검」 이슈**로 올립니다. 목록(`installer/catalog/`)은 자동으로 고치지 않습니다. 같은 날 에이전트가 후보를 검증해 보고하고, 사람이 고른 것만 주 단위로 PR 로 반영합니다 (AGENTS.md 「주간 점검 반영」).

판정 기준은 GitHub 숫자입니다. 인스타·스레드·유튜브 같은 SNS 는 자동으로 읽지 않고, 본 것을 **「후보 제보」 이슈 양식**으로 남기면 다음 주간 이슈에 모입니다.

## 돌아가는 방식

| 언제 | 누가 | 하는 일 |
| --- | --- | --- |
| 매주 일요일 08:17 (한국 시간) | GitHub Actions `.github/workflows/watch.yml` | `scan.js` 실행 → 이슈 올림, 지난주 이슈 닫음, 비교용 기록과 건강 점수(`health.json`)를 `watch-data` 브랜치에 저장 → `pages.yml` 이 화면을 다시 배포 |
| 아무 때나 | 누구나 | 「후보 제보」 이슈 양식에 링크를 남김 |
| 매주 일요일 이슈가 올라온 뒤 | 에이전트 (AGENTS.md 절차) | 검토 후보 상위 몇 개와 정리 후보를 검증해 보고, 지난주 이슈에서 고른 것은 PR 로 반영 |
| 분기마다 | 사람 + 에이전트 | 놓친 것·잘못 들어온 것을 보고 `sources.json` 숫자를 고침 |

직접 돌리려면 Actions 탭 → watch → Run workflow. 로컬에서는 `GITHUB_TOKEN=... node installer/watch/scan.js --prev 지난.json --out 새.json --issue 본문.md --health 건강점수.json`.

## 이슈에 나오는 것

- **검토 후보**: 관문을 `weeksForReview` 주 연속 넘은 저장소. 하루 이틀 반짝 뜬 것을 거릅니다.
- **새로 걸린 후보**: 이번 주 처음 관문을 넘은 저장소.
- **지금 목록 정리 후보**: 저장소 없음(404)·옮겨짐·개발 종료 표시(archived), `staleDays` 일 넘게 커밋 없음, 별이 `starDropWeeks` 주 연속 줄어듦, 공식 마켓에서 빠짐, 공식 마켓에 같은 이름이 새로 생김.
- **설치 안내가 바뀐 항목**: README 의 설치 명령 줄이 지난주와 달라짐. 설치 단계를 다시 확인할 때입니다.
- **추천 묶음 점검**: 작업 영역(`rules.yaml` `profiles`)마다 항목 수와 너무 적거나(`minItems` 미만) 많은(`maxItems` 초과) 묶음, 정리 후보가 걸린 묶음·추천 규칙, 후보마다 맞는 묶음(목표 키워드로 판정), 어느 묶음에도 안 맞는 후보가 같은 토픽으로 `newGroupMin` 개 이상 모이면 **새 묶음 후보**.
- 공식 마켓플레이스(`official`)에 추가·빠진 플러그인, awesome 목록(`awesome`)에 새로 들어온 저장소, 열린 「후보 제보」 이슈.

## 건강 점수 (웹 화면에 보임)

목록 항목의 GitHub 저장소를 다섯 기준으로 보고 하나에 1점씩 매깁니다. 누구나 GitHub 에서 같은 숫자를 확인할 수 있는 것만 씁니다. 기준 글과 숫자는 `catalog/meta.json` `health` 한 곳에 있고, 화면(guide.html 「건강 점수는 이렇게 매깁니다」)은 그 글을 그대로 보여 줍니다.

| 기준 | 통과 조건 | 보는 값 |
| --- | --- | --- |
| 개발 종료 표시 없음 | 저장소가 있고, 만든 사람이 「개발 종료」 표시(GitHub archived, 읽기 전용 잠금)를 하지 않음 | `archived`, 404 |
| 최근 커밋 | 최근 90일 안에 커밋 | `pushed_at` |
| 사용자 수 | 별 500개 이상 (후보 관문 `minStars` 와 같은 수) | `stargazers_count` |
| 이슈 대응 | 최근 90일에 새로 열린 이슈(PR 제외, 최근 100개까지)의 절반 이상이 닫혔거나 답글이 있음. 새 이슈가 없으면 통과, 이슈 기능이 꺼져 있거나 조회에 실패하면 미통과 | 이슈 목록 `state`, `comments` |
| 라이선스 | 라이선스가 있음 | `license` |

결과는 `watch-data` 브랜치 `health.json` (`{ date, checks, items: { 항목 id: { repo, score, of, pass, facts } } }`). GitHub 저장소가 아닌 항목은 점수가 없습니다. 한 저장소의 여러 항목(예: 공식 마켓의 플러그인)은 저장소 점수를 같이 씁니다.

## 후보 관문 (`sources.json` `gate`)

1. `queries` 로 검색 (`{pushed}` = `maxDaysSincePush` 일 전, `{created}` = `createdWithinDays` 일 전). 이미 목록에 있는 것, 개발 종료 표시(archived)·포크, `excludeName` 에 맞는 이름은 뺌.
2. 별 `minStars` 이상 **또는** 4주 증가 `minGrowth28d` 이상, 최근 `maxDaysSincePush` 일 안에 커밋, 라이선스 있음.
3. README 에 설치 명령(`/plugin`, `npx skills add`, `claude mcp add`, `uvx`, `npm i` 등)이 있음. 상위 `maxReadmeChecks` 개만 확인.

GitHub 에는 별 증가(트렌딩) API 가 없어서 매주 별 수를 `watch-data` 브랜치 `snapshot.json` 에 남기고 차이를 셉니다. 기록이 없으면 첫 주는 증가량 없이 나오고, 만든 지 28일 안 된 저장소는 지금 별 수를 증가로 봅니다.

`genericTopics` 는 새 묶음 후보를 셀 때 무시하는 흔한 토픽(`claude-code`, `mcp` 등)입니다.
