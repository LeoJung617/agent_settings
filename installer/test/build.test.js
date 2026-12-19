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
  assert.match(errs, /기준에 없는 배지 zzz/);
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

test('기준(rules.yaml)을 따름: 자원 종류·배지·core/pick·에이전트', () => {
  const d = load();
  assert.strictEqual(d.std.standard, 'agent_toolkit.rules');
  const { typeOf } = require('../build.js');
  d.items.forEach((it) => assert.ok(d.std.resource_types.includes(typeOf(it)), it.id));
  const bad = load();
  bad.std = { ...bad.std, flags: Object.fromEntries(Object.entries(bad.std.flags).filter(([k]) => k !== 'hooks')), resource_types: bad.std.resource_types.filter((t) => t !== 'mcp'), engines: bad.std.engines.filter((e) => e.id !== 'grok') };
  const errs = validate(bad).join('\n');
  assert.match(errs, /기준에 없는 배지 hooks/);
  assert.match(errs, /기준에 없는 자원 종류 mcp/);
  assert.match(errs, /engines 에 grok/);
  const v2 = load();
  v2.std = { ...v2.std, version: 99 };
  assert.match(validate(v2).join('\n'), /모르는 버전 99/);
});

test('배지·작업 영역·모드·추천 규칙은 모두 catalog/rules.yaml 에서, 무닌 연동은 없음', () => {
  const CAT = require('../catalog.js');
  const d = load();
  for (const [f, label] of Object.entries(d.std.flags)) if (!['core', 'pick'].includes(f)) assert.strictEqual(CAT.FLAGS[f].label, label);
  assert.deepStrictEqual(CAT.PROFILES, d.std.profiles);
  assert.deepStrictEqual(CAT.MODES, d.std.modes);
  assert.deepStrictEqual(CAT.RULES, d.std.recommend);
  assert.ok(!('muninnReport' in CAT.STANDARD) && !('muninn_report' in d.std), '무닌 기록 모양은 없어야 함');
  assert.ok(CAT.PROFILES.every((p) => !('area' in p)), '작업 영역에 무닌 영역(area)은 없어야 함');
  const fs = require('node:fs'), path = require('node:path');
  for (const f of ['standards', 'sync.js']) assert.ok(!fs.existsSync(path.join(__dirname, '..', f)), `${f} 는 없어야 함`);
  const bad = load();
  bad.items = bad.items.map((it) => (it.id === 'caveman' ? { ...it, profiles: ['saver'] } : it));
  assert.match(validate(bad).join('\n'), /모르는 작업 영역 saver \(모드이므로 modes 에 넣으세요\)/);
  const noRec = load();
  noRec.std = { ...noRec.std, recommend: undefined };
  assert.match(validate(noRec).join('\n'), /rules\.yaml: profiles·recommend 가 없음/);
});

test('게임 작업 영역: Godot 프로젝트 신호, 엔진 스킬 둘은 겹침', () => {
  const d = load();
  assert.ok(d.profiles.some((p) => p.id === 'game'));
  assert.ok(d.rules.signals.some((s) => s.items.includes('gdas-godot') && s.if.names && s.if.names.includes('project.godot')));
  assert.ok(d.rules.overlaps.some((o) => o.items.includes('gdas-godot') && o.items.includes('gdas-bevy')));
  for (const id of ['game-studios', 'sprite-gen', 'pixelcore']) assert.ok(d.items.find((it) => it.id === id).profiles.includes('game'), id);
  // 엔진 스킬은 작업 영역만으로는 넣지 않고, 엔진 신호·키워드가 있을 때만
  for (const id of ['gdas-godot', 'gdas-bevy']) assert.ok(!d.items.find((it) => it.id === id).profiles.includes('game'), id);
  // 웹·앱 개발을 고른 사람에게 게임 도구가 체크되지 않게
  for (const id of ['gdas-godot', 'gdas-bevy', 'game-studios']) assert.ok(!d.items.find((it) => it.id === id).profiles.includes('dev'), id);
});

test('yaml-lite: 기준 파일 형식', () => {
  const { parse } = require('../yaml-lite.js');
  assert.deepStrictEqual(parse('a: 1\nb: [x, "y z", 3]\nc:   # 주석\n  d: "e # f"\n  g: {h: true}\nlist:\n  - one\n  - k: v\n    k2: [1]\n'),
    { a: 1, b: ['x', 'y z', 3], c: { d: 'e # f', g: { h: true } }, list: ['one', { k: 'v', k2: [1] }] });
  assert.throws(() => parse('a: |\n  b'), /지원하지 않는/);
});

test('항목·단계의 모르는 키(오타)를 찾아냄', () => {
  const d = load();
  d.items[0] = { ...d.items[0], profile: ['dev'] };
  d.items[1] = { ...d.items[1], steps: [{ ...d.items[1].steps[0], agent: ['claude'] }] };
  const errs = validate(d);
  assert.ok(errs.some((e) => e.includes('모르는 키 profile')), errs.join('\n'));
  assert.ok(errs.some((e) => e.includes('모르는 키 agent')), errs.join('\n'));
});

test('목록이 바뀌면 플러그인 버전을 올림 (catalog/released.json)', () => {
  const pv = require('../.claude-plugin/plugin.json').version;
  const rel = require('../catalog/released.json');
  assert.strictEqual(rel[pv], require('../catalog.js').VERSION,
    `플러그인 ${pv} 에 기록된 목록과 지금 목록이 다릅니다. installer/.claude-plugin/plugin.json 의 version 을 올리고 node installer/build.js 를 실행하세요.`);
});

test('CHANGELOG.md 맨 위가 지금 플러그인 버전이고 날짜가 있음 (웹 화면 버전 표시에 씀)', () => {
  const { release } = require('../build.js');
  const r = release();
  assert.deepStrictEqual(r.errs, [], r.errs.join('\n'));
  assert.match(r.date, /^\d{4}-\d{2}-\d{2}$/);
  const CAT = require('../catalog.js');
  assert.deepStrictEqual(CAT.RELEASE, { version: r.version, date: r.date }, 'catalog.js 의 버전 표시가 낡음: node installer/build.js');
});


test('새 자원 종류·주의 배지·에이전트 글이 meta.json 에 없으면 build 가 막는다', () => {
  const d = load();
  d.std = { ...d.std, resource_types: [...d.std.resource_types, 'workflow'] };
  d.meta = { ...d.meta, flagWarns: { ...d.meta.flagWarns }, engineGuide: { ...d.meta.engineGuide } };
  delete d.meta.flagWarns.paid;
  delete d.meta.engineGuide.grok;
  const errs = validate(d).join('\n');
  assert.match(errs, /자원 종류 workflow/);
  assert.match(errs, /주의 배지 paid/);
  assert.match(errs, /engineGuide: grok/);
});

test('건강 점수 기준: 다섯 기준이 다 있고, 채점 숫자가 화면 글(rule)에 그대로 적혀 있다', () => {
  const { checkHealth } = require('../build.js');
  const C = require('../catalog.js');
  assert.deepStrictEqual(checkHealth(C.HEALTH), []);
  assert.deepStrictEqual(C.HEALTH.checks.map((c) => c.id), ['alive', 'recent', 'stars', 'issues', 'license']);
  const changed = JSON.parse(JSON.stringify(C.HEALTH));
  changed.checks.find((c) => c.id === 'stars').min = 1000;
  assert.ok(checkHealth(changed).some((e) => /stars: rule 글에 min 값\(1,000\)/.test(e)));
  assert.ok(checkHealth({ checks: changed.checks.filter((c) => c.id !== 'license') }).some((e) => /license 가 없음/.test(e)));
  const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'guide.html'), 'utf8');
  for (const c of C.HEALTH.checks) assert.ok(!html.includes(c.rule), `기준 글을 guide.html 에 직접 적지 않음 (meta.json health): ${c.id}`);
  assert.match(html, /fetch\('health\.json'\)/);
});
