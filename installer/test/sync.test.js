// 2nd brain ↔ 카탈로그 변환·비교 (2nd brain 호출 없이, get_item 결과 형식을 흉내 냄)
const test = require('node:test');
const assert = require('node:assert');
const { load } = require('../build.js');
const { exportEntries, parseBrainText, apply } = require('../sync.js');

const asBrain = (e, status = 'candidate') => `## [${e.domain}/${e.kind}] ${e.title}${status === 'candidate' ? ' (candidate)' : ''}  \`${e.slug}\`\n_${e.summary}_\n\n${e.body}`;
const exported = () => exportEntries(load());

test('내보내기: 항목마다 1건 + 규칙 1건, 형식이 맞음', () => {
  const ex = exported();
  assert.strictEqual(ex.length, load().items.length + 1);
  for (const e of ex) {
    assert.ok(['skill', 'mcp', 'config'].includes(e.kind));
    assert.ok(e.slug && e.title && e.summary && e.body && e.evidence);
  }
  assert.strictEqual(ex.find((e) => e.slug === 'setup-playwright-mcp').kind, 'mcp');
});

test('왕복: 내보낸 그대로 읽어 오면 바뀐 점 없음', () => {
  const r = apply(exported().map((e) => asBrain(e)), { dryRun: true });
  assert.ok(r.ok, r.errs.join('\n'));
  assert.deepStrictEqual(r.rows.filter((x) => x.change !== '수정'), []);
  assert.deepStrictEqual(r.rows.filter((x) => x.change === '수정' && x.fields.some((f) => f !== 'brainStatus')), []);
  assert.strictEqual(r.rulesChanged, false);
});

test('2nd brain 에서 추가·삭제·수정·승격한 것을 찾아냄', () => {
  const ex = exported();
  const texts = [];
  for (const e of ex) {
    if (e.slug === 'setup-reanimate') continue; // 삭제 (규칙이 가리키지 않는 항목)
    let body = e.body;
    if (e.slug === 'setup-unslop') body = body.replace('"line": "AI 티 나는 UI를 깔끔하게 고쳐 주는 스킬"', '"line": "바뀐 설명"');
    texts.push(asBrain({ ...e, body }, e.slug === 'setup-ponytail' ? 'proven' : 'candidate'));
  }
  const added = { ...ex[0], slug: 'setup-new-tool', body: '```json setup-catalog\n' + JSON.stringify({ ...load().items[0], no: 99, id: 'new-tool', name: 'New Tool' }) + '\n```' };
  texts.push(asBrain(added));
  const r = apply(texts, { dryRun: true });
  assert.ok(r.ok, r.errs.join('\n'));
  const by = (c) => r.rows.filter((x) => x.change === c).map((x) => x.id);
  assert.deepStrictEqual(by('추가'), ['new-tool']);
  assert.deepStrictEqual(by('삭제'), ['reanimate']);
  assert.ok(by('검증됨으로 승격').includes('ponytail'));
  assert.ok(r.rows.some((x) => x.change === '수정' && x.id === 'unslop' && x.fields.includes('line')));
});

test('2nd brain 데이터가 깨져 있으면 반영하지 않음', () => {
  const texts = exported().filter((e) => e.slug !== 'setup-supabase-mcp').map((e) => asBrain(e));
  const r = apply(texts, { dryRun: true });
  assert.strictEqual(r.ok, false);
  assert.ok(r.errs.some((x) => x.includes('supabase-mcp')), '규칙이 지운 항목을 가리킴');
});

test('get_item 헤더에서 상태와 slug 를 읽음', () => {
  const p = parseBrainText('## [common/mcp] 세팅 카탈로그: X  `setup-x`\n_s_\n\n```json setup-catalog\n{"id":"x"}\n```');
  assert.deepStrictEqual([p.type, p.status, p.slug, p.data.id], ['item', 'proven', 'setup-x', 'x']);
});
