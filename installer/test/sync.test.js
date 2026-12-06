// 무닌 ↔ 도구 목록 비교 (무닌 호출 없이, get 결과 형식을 흉내 냄)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { load } = require('../build.js');
const { exportRecords, parseRecordText, propose, updateWings } = require('../sync.js');

// 무닌 renderRecords 와 같은 모양
const asMuninn = (r, state = 'candidate', id = `r-${r.body.name}`) =>
  `## [${r.kind}${state === 'asset' ? '' : ` · ${state}`}] ${r.title}  \`${id}\`\n_${r.summary}_\nagent_settings · making\n\n` +
  Object.entries(r.body).map(([k, v]) => `**${k}**: ${typeof v === 'string' ? v : JSON.stringify(v)}`).join('\n\n') + '\n';
const exported = () => exportRecords(load());
const edit = (r, from, to) => ({ ...r, body: { ...r.body, how_to: r.body.how_to.replace(from, to) } });
const UNSLOP_LINE = '"line": "AI 티 나는 UI를 깔끔하게 고쳐 주는 스킬"';

test('내보내기: 도구마다 resource 기록 1건, 무닌 형식과 git 원본 링크', () => {
  const ex = exported();
  const wings = load().wings;
  assert.strictEqual(ex.length, load().items.length);
  for (const r of ex) {
    assert.strictEqual(r.kind, 'resource');
    assert.deepStrictEqual(Object.keys(r.body).filter((k) => !['type', 'name', 'ref', 'flags', 'good_for', 'cost_note', 'how_to'].includes(k)), []);
    assert.ok(wings.resource_types.includes(r.body.type));
    r.body.flags.forEach((f) => assert.ok(f in wings.flags, f));
    assert.match(r.body.ref, /agent_settings\/blob\/main\/installer\/catalog\/items\.json#id=/);
    assert.deepStrictEqual(r.links, [{ to: r.body.ref, rel: 'derived_from', basis: 'stated' }]);
  }
});

test('왕복: 내보낸 그대로면 제안 없음', () => {
  const r = propose(exported().map((e) => asMuninn(e)));
  assert.ok(r.ok, r.errs.join('\n'));
  assert.deepStrictEqual([r.rows, r.pending], [[], []]);
});

test('자산인 추가·수정만 제안하고, 후보는 보류, 없는 항목은 지우지 않음', () => {
  const texts = [];
  for (const e of exported()) {
    const id = e.body.name;
    if (id === 'reanimate') continue;
    if (id === 'unslop') { assert.ok(e.body.how_to.includes(UNSLOP_LINE)); texts.push(asMuninn(edit(e, UNSLOP_LINE, '"line": "바뀐 설명"'), 'asset')); continue; }
    if (id === 'egm') { texts.push(asMuninn(edit(e, '"tier": "pick"', '"tier": "core"'), 'candidate')); continue; }
    if (id === 'ecc') { texts.push(asMuninn(edit(e, '"tier": "pick"', '"tier": "core"'), 'retired')); continue; }
    texts.push(asMuninn(e, id === 'ponytail' ? 'asset' : 'candidate'));
  }
  const base = exported()[0];
  const add = (id, no, state) => asMuninn({ ...base, body: { ...base.body, name: id, how_to: '```json setup-catalog\n' + JSON.stringify({ ...load().items[0], no, id, name: id }) + '\n```' } }, state);
  texts.push(add('new-asset', 98, 'asset'), add('new-candidate', 99, 'candidate'));
  const r = propose(texts);
  assert.ok(r.ok, r.errs.join('\n'));
  const by = (c, list = r.rows) => list.filter((x) => x.change === c).map((x) => x.id).sort();
  assert.deepStrictEqual(by('추가'), ['new-asset']);
  assert.deepStrictEqual(by('수정'), ['unslop']);
  assert.deepStrictEqual(by('검증됨 표시'), ['ponytail']);
  assert.deepStrictEqual(by('추가', r.pending), ['new-candidate']);
  assert.deepStrictEqual(by('수정', r.pending), ['egm']);
  assert.ok(![...r.rows, ...r.pending].some((x) => x.id === 'reanimate' || x.id === 'ecc'));
});

test('제안이 무닌 기준을 어기면 쓰지 않음', () => {
  const e = exported().find((x) => x.body.name === 'unslop');
  const r = propose([asMuninn(edit(e, '"tier": "pick"', '"tier": "made-up"'), 'asset')], { write: true });
  assert.strictEqual(r.ok, false);
  assert.ok(r.errs.some((x) => x.includes('unslop') && x.includes('tier')));
});

test('예전 self-assetizer 형식도 읽음', () => {
  const p = parseRecordText('## [common/mcp] 세팅 카탈로그: X (candidate)  `setup-x`\n_s_\n\n```json setup-catalog\n{"id":"x"}\n```');
  assert.deepStrictEqual([p.type, p.status, p.slug, p.data.id], ['item', 'candidate', 'setup-x', 'x']);
  assert.strictEqual(parseRecordText('## [resource] X  `r1`\n\n**how_to**: ```json setup-catalog\n{"id":"x"}\n```').status, 'asset');
});

test('새 wings 기준: 도구 목록이 어기면 바꾸지 않음', () => {
  const cur = fs.readFileSync(path.join(__dirname, '..', 'standards', 'wings.yaml'), 'utf8');
  assert.deepStrictEqual(updateWings(cur, 'x').changed, []);
  const r = updateWings(cur.replace(/^\s*hooks:.*\n/m, ''), 'x');
  assert.strictEqual(r.ok, false);
  assert.ok(r.errs.some((x) => x.includes('hooks')));
});
