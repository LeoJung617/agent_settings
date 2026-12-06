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
  assert.match(errs, /모르는 배지 zzz/);
});

test('데이터에 새 항목을 넣으면 코드 수정 없이 스크립트에 반영', () => {
  const d = load();
  d.items.push({ no: 35, id: 'new-tool', name: 'New Tool', cat: '테스트', tier: 'pick', line: 'l', what: 'w', use: 'u', repo: 'https://example.com',
    profiles: ['dev'], needs: [], flags: [], steps: [{ op: 'plugin', name: 'new-tool', src: 'acme/new-tool', id: 'new-tool@acme' }] });
  assert.deepStrictEqual(validate(d), []);
  const CAT = { ITEMS: d.items, OFFICIAL: d.meta.official };
  const { generate } = require('../generator.js');
  const g = generate({ os: 'linux', code: true, scope: 'user', ids: ['new-tool'] }, CAT);
  assert.match(g.script, /plugin 'new-tool' 'acme\/new-tool' 'new-tool@acme'/);
});
