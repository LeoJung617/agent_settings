// 카탈로그 데이터(catalog/*.json) 검사와 생성 파일 동기화
const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { load, validate } = require('../build.js');

test('catalog.js 가 catalog/*.json 과 같음 (고친 뒤 build 안 돌리면 실패)', () => {
  execFileSync('node', [path.join(__dirname, '..', 'build.js'), '--check']);
});

test('현재 데이터에 오류 없음', () => {
  assert.deepStrictEqual(validate(load()), []);
});

test('항목을 지우면 그 항목을 가리키는 규칙을 찾아냄', () => {
  const d = load();
  d.items = d.items.filter((it) => it.id !== 'supabase-mcp');
  const errs = validate(d);
  assert.ok(errs.some((e) => e.includes('supabase-mcp')), errs.join('\n'));
});

test('잘못된 작업 영역·배지·중복 id 를 찾아냄', () => {
  const d = load();
  d.items.push({ ...d.items[0], profiles: ['nope'], flags: ['zzz'] });
  const errs = validate(d).join('\n');
  assert.match(errs, /id 중복/);
  assert.match(errs, /모르는 작업 영역 nope/);
  assert.match(errs, /무닌 기준에 없는 배지 zzz/);
});

test('데이터에 새 항목을 넣으면 코드 수정 없이 스크립트에 반영', () => {
  const d = load();
  d.items.push({ no: 99, id: 'new-tool', name: 'New Tool', cat: '테스트', tier: 'pick', line: 'l', what: 'w', use: 'u', repo: 'https://example.com',
    profiles: ['dev'], needs: [], flags: [], steps: [{ op: 'plugin', name: 'new-tool', src: 'acme/new-tool', id: 'new-tool@acme' }] });
  assert.deepStrictEqual(validate(d), []);
  const CAT = { ITEMS: d.items, OFFICIAL: d.meta.official };
  const { generate } = require('../generator.js');
  const g = generate({ os: 'linux', code: true, scope: 'user', ids: ['new-tool'] }, CAT);
  assert.match(g.script, /plugin 'new-tool' 'acme\/new-tool' 'new-tool@acme'/);
});

test('무닌 기준(wings)을 따름: 자원 종류·배지·core/pick', () => {
  const d = load();
  assert.strictEqual(d.wings.standard, 'muninn.wings');
  const { typeOf } = require('../build.js');
  d.items.forEach((it) => assert.ok(d.wings.resource_types.includes(typeOf(it)), it.id));
  const bad = load();
  bad.wings = { ...bad.wings, flags: Object.fromEntries(Object.entries(bad.wings.flags).filter(([k]) => k !== 'hooks')), resource_types: bad.wings.resource_types.filter((t) => t !== 'mcp') };
  const errs = validate(bad).join('\n');
  assert.match(errs, /무닌 기준에 없는 배지 hooks/);
  assert.match(errs, /무닌 기준에 없는 자원 종류 mcp/);
  const v2 = load();
  v2.wings = { ...v2.wings, version: 99 };
  assert.match(validate(v2).join('\n'), /모르는 버전 99/);
});

test('배지 이름·작업 영역·모드·추천 규칙은 모두 무닌 wings 에서', () => {
  const CAT = require('../catalog.js');
  const d = load();
  for (const [f, label] of Object.entries(d.wings.flags)) if (!['core', 'pick'].includes(f)) assert.strictEqual(CAT.FLAGS[f].label, label);
  // wings v4 부터 작업 영역·모드·추천 규칙은 무닌 services/agent_settings.yaml 에 있음
  const src = d.wings.version >= 4 ? d.service : d.wings;
  assert.deepStrictEqual(CAT.PROFILES, src.profiles);
  assert.deepStrictEqual(CAT.MODES, src.modes);
  assert.deepStrictEqual(CAT.RULES, src.recommend);
  assert.ok(!require('node:fs').existsSync(require('node:path').join(__dirname, '..', 'standards', 'draft-rules.json')), '임시 초안은 지움');
  const bad = load();
  bad.items = bad.items.map((it) => (it.id === 'caveman' ? { ...it, profiles: ['saver'] } : it));
  assert.match(validate(bad).join('\n'), /모르는 작업 영역 saver \(모드이므로 modes 에 넣으세요\)/);
  const noRec = load();
  if (noRec.wings.version >= 4) {
    noRec.service = { ...noRec.service, recommend: undefined };
    assert.match(validate(noRec).join('\n'), /agent_settings\.yaml: profiles·recommend 가 없음/);
    const noSvc = load();
    noSvc.service = null;
    assert.match(validate(noSvc).join('\n'), /wings v4 부터/);
  } else {
    noRec.wings = { ...noRec.wings, recommend: undefined };
    assert.match(validate(noRec).join('\n'), /wings v3 이상 필요/);
  }
});

test('yaml-lite: 무닌 기준 파일 형식', () => {
  const { parse } = require('../yaml-lite.js');
  assert.deepStrictEqual(parse('a: 1\nb: [x, "y z", 3]\nc:   # 주석\n  d: "e # f"\n  g: {h: true}\nlist:\n  - one\n  - k: v\n    k2: [1]\n'),
    { a: 1, b: ['x', 'y z', 3], c: { d: 'e # f', g: { h: true } }, list: ['one', { k: 'v', k2: [1] }] });
  assert.throws(() => parse('a: |\n  b'), /지원하지 않는/);
});
