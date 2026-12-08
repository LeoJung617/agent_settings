// 실행: node --test installer/test/*.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const CAT = require('../catalog.js');
const { generate } = require('../generator.js');
const { recommend, loadoutArea } = require('../cli.js');
const CLI = path.join(__dirname, '..', 'cli.js');

function fixture(files) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'fx-'));
  for (const [f, body] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), body); }
  return d;
}
const ids = (r) => r.items.map((x) => x.id);

test('웹 TS + Supabase 프로젝트', () => {
  const d = fixture({
    'package.json': JSON.stringify({ dependencies: { next: '15', react: '19', '@supabase/supabase-js': '2' }, devDependencies: { typescript: '5' } }),
    'tsconfig.json': '{}', 'app/page.tsx': '', 'app/layout.tsx': '', 'app/x.tsx': '', 'README.md': '# 쇼핑몰',
  });
  const r = recommend(d);
  for (const id of ['superpowers', 'playwright-mcp', 'unslop', 'mattpocock-skills', 'supabase-mcp', 'ponytail']) assert.ok(ids(r).includes(id), id);
  assert.ok(r.profiles.includes('dev'));
  assert.ok(!ids(r).includes('ecc'), '훅 많은 올인원은 근거 없이 넣지 않음');
  assert.ok(r.items.every((x) => x.why.length > 0), '모든 추천에 근거');
});

test('블렌더 폴더 + 목표 문장', () => {
  const d = fixture({ 'scene.blend': 'x', 'notes.txt': '' });
  const r = recommend(d, '인스타 릴스용 3D 영상 만들기');
  assert.ok(ids(r).includes('blender-mcp'));
  assert.ok(ids(r).includes('instagram'));
  assert.ok(r.profiles.includes('creative') && r.profiles.includes('marketing'));
  assert.ok(!ids(r).includes('higgsfield'), '유료 항목은 근거 없이 넣지 않음');
});

test('빈 폴더는 공통 필수만', () => {
  const r = recommend(fixture({}));
  assert.deepStrictEqual(ids(r).sort(), CAT.ITEMS.filter((i) => i.tier === 'core').map((i) => i.id).sort());
});

test('loadout 기록 area 는 고른 작업 영역의 area 첫 값 (무닌 wings record_as.loadout)', () => {
  for (const p of CAT.PROFILES) assert.strictEqual(loadoutArea(p.id), p.area[0], p.id);
  assert.strictEqual(loadoutArea(null), null);
  assert.strictEqual(loadoutArea('없는-영역'), null);
  const r = recommend(fixture({ 'scene.blend': 'x' }), '인스타 릴스용 3D 영상 만들기');
  assert.strictEqual(r.area, loadoutArea(r.profile));
  assert.strictEqual(recommend(fixture({})).area, null, '작업 영역이 없으면 area 를 지어내지 않음');
});

test('install 은 --yes 없이 실행하지 않음', () => {
  const out = execFileSync('node', [CLI, 'install', '--ids', 'superpowers', '--os', 'linux']).toString();
  assert.match(out, /--yes/);
});

test('모르는 id 는 거부', () => {
  assert.throws(() => execFileSync('node', [CLI, 'script', '--ids', 'nope'], { stdio: 'pipe' }));
});

test('에이전트 모드: 묻는 단계와 로그인 단계를 빼고 안내로', () => {
  for (const o of ['linux', 'windows']) {
    const g = generate({ os: o, code: true, scope: 'user', ids: ['higgsfield', 'agent-reach'], agent: true }, CAT);
    assert.doesNotMatch(g.script, /run 'higgsfield auth login'|\{ higgsfield auth login \}|run 'agent-reach setup'|\{ agent-reach setup \}|Read-Host|ask "/);
    assert.ok(g.notes.some((n) => n.includes('higgsfield auth login')));
  }
  const h = generate({ os: 'linux', code: true, scope: 'user', ids: ['higgsfield'] }, CAT);
  assert.match(h.script, /higgsfield auth login/, '사람 모드에선 그대로 실행');
});

test('script 명령 출력이 bash 문법에 맞음', () => {
  const s = execFileSync('node', [CLI, 'script', '--ids', 'superpowers,playwright-mcp,instagram', '--os', 'mac', '--scope', 'project', '--agent']).toString();
  const f = path.join(os.tmpdir(), `cli-${Date.now()}.sh`);
  fs.writeFileSync(f, s);
  execFileSync('bash', ['-n', f]);
});

test('무닌 기준: 비용 절약은 모드로, 리버스는 이유가 필요한 영역으로', () => {
  const r = recommend(fixture({}), '토큰 비용 절약하면서 바이너리 리버스 분석');
  assert.deepStrictEqual(r.modes, ['saver']);
  assert.ok(!r.profiles.includes('saver'));
  assert.ok(r.items.some((x) => x.id === 'caveman'));
  assert.ok(r.profiles.includes('reverse'));
  assert.deepStrictEqual(r.needsReason, ['reverse']);
  assert.match(r.standard, /^muninn\.wings v[34]$/);
});
