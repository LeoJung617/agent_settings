// 2nd brain(제안) → 저장소(원본) 비교 (2nd brain 호출 없이, get_item 결과 형식을 흉내 냄)
const test = require('node:test');
const assert = require('node:assert');
const { load } = require('../build.js');
const { exportEntries, parseBrainText, propose } = require('../sync.js');

const asBrain = (e, status = 'candidate') => `## [${e.domain}/${e.kind}] ${e.title}${status === 'candidate' ? ' (candidate)' : ''}  \`${e.slug}\`\n_${e.summary}_\n\n${e.body}`;
const exported = () => exportEntries(load());
const edit = (e, from, to) => ({ ...e, body: e.body.replace(from, to) });
const UNSLOP_LINE = '"line": "AI 티 나는 UI를 깔끔하게 고쳐 주는 스킬"';

test('내보내기: 항목마다 1건 + 규칙 1건, 형식이 맞음', () => {
  const ex = exported();
  assert.strictEqual(ex.length, load().items.length + 1);
  for (const e of ex) {
    assert.ok(['skill', 'mcp', 'config'].includes(e.kind));
    assert.ok(e.slug && e.title && e.summary && e.body && e.evidence);
  }
  assert.strictEqual(ex.find((e) => e.slug === 'setup-playwright-mcp').kind, 'mcp');
});

test('왕복: 내보낸 그대로면 제안 없음', () => {
  const r = propose(exported().map((e) => asBrain(e)));
  assert.ok(r.ok, r.errs.join('\n'));
  assert.deepStrictEqual([r.rows, r.pending, r.rulesChanged, r.rulesPending], [[], [], false, false]);
});

test('proven 인 추가·수정만 제안하고, candidate 는 보류, 없는 항목은 지우지 않음', () => {
  assert.ok(load().items[0].line.length && exported().find((e) => e.slug === 'setup-unslop').body.includes(UNSLOP_LINE));
  const texts = [];
  for (const e of exported()) {
    if (e.slug === 'setup-reanimate') continue; // 2nd brain 에 없음 → 그래도 지우지 않음
    if (e.slug === 'setup-unslop') { texts.push(asBrain(edit(e, UNSLOP_LINE, '"line": "바뀐 설명"'), 'proven')); continue; }
    if (e.slug === 'setup-egm') { texts.push(asBrain(edit(e, '"tier": "pick"', '"tier": "core"'), 'candidate')); continue; }
    texts.push(asBrain(e, e.slug === 'setup-ponytail' ? 'proven' : 'candidate'));
  }
  const base = exported()[0];
  const newItem = (id, no) => ({ ...base, slug: `setup-${id}`, body: '```json setup-catalog\n' + JSON.stringify({ ...load().items[0], no, id, name: id }) + '\n```' });
  texts.push(asBrain(newItem('new-proven', 98), 'proven'));
  texts.push(asBrain(newItem('new-candidate', 99), 'candidate'));
  const r = propose(texts);
  assert.ok(r.ok, r.errs.join('\n'));
  const by = (c, list = r.rows) => list.filter((x) => x.change === c).map((x) => x.id).sort();
  assert.deepStrictEqual(by('추가'), ['new-proven']);
  assert.deepStrictEqual(by('수정'), ['unslop']);
  assert.ok(r.rows.find((x) => x.id === 'unslop').fields.includes('line'));
  assert.deepStrictEqual(by('검증됨 표시'), ['ponytail']);
  assert.deepStrictEqual(by('추가', r.pending), ['new-candidate']);
  assert.deepStrictEqual(by('수정', r.pending), ['egm']);
  assert.ok(!r.rows.some((x) => x.id === 'reanimate'));
  const r2 = propose(texts, { includeCandidates: true });
  assert.ok(r2.rows.some((x) => x.id === 'egm') && r2.rows.some((x) => x.id === 'new-candidate'));
});

test('규칙 변경도 proven 일 때만 제안', () => {
  const ex = exported();
  const rules = ex.find((e) => e.slug === 'setup-catalog-rules');
  const changed = edit(rules, '"minFiles": 300', '"minFiles": 500');
  const others = ex.filter((e) => e !== rules).map((e) => asBrain(e));
  assert.strictEqual(propose([...others, asBrain(changed, 'candidate')]).rulesPending, true);
  const r = propose([...others, asBrain(changed, 'proven')]);
  assert.ok(r.ok && r.rulesChanged && !r.rulesPending);
});

test('제안이 카탈로그 검사를 깨면 쓰지 않음', () => {
  const ex = exported();
  const rules = ex.find((e) => e.slug === 'setup-catalog-rules');
  const broken = edit(rules, '"supabase-mcp"', '"no-such-tool"');
  const r = propose([asBrain(broken, 'proven')], { write: true });
  assert.strictEqual(r.ok, false);
  assert.ok(r.errs.some((x) => x.includes('no-such-tool')));
});

test('get_item 헤더에서 상태와 slug 를 읽음', () => {
  const p = parseBrainText('## [common/mcp] 세팅 카탈로그: X  `setup-x`\n_s_\n\n```json setup-catalog\n{"id":"x"}\n```');
  assert.deepStrictEqual([p.type, p.status, p.slug, p.data.id], ['item', 'proven', 'setup-x', 'x']);
});
