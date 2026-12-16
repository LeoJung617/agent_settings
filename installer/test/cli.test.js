// 실행: node --test installer/test/*.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const CAT = require('../catalog.js');
const { generate } = require('../generator.js');
const { recommend } = require('../cli.js');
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

test('기준: 비용 절약은 모드로, 리버스는 이유가 필요한 영역으로', () => {
  const r = recommend(fixture({}), '토큰 비용 절약하면서 바이너리 리버스 분석');
  assert.deepStrictEqual(r.modes, ['saver']);
  assert.ok(!r.profiles.includes('saver'));
  assert.ok(r.items.some((x) => x.id === 'caveman'));
  assert.ok(r.profiles.includes('reverse'));
  assert.deepStrictEqual(r.needsReason, ['reverse']);
  assert.ok(!('area' in r), '무닌 영역(area)은 결과에 없음');
  assert.match(r.standard, /^agent_settings\.rules v1$/);
});

// 에이전트가 읽는 출력: install --json
test('install --json (--yes 없음): 계획만 JSON 으로', () => {
  const out = JSON.parse(execFileSync(process.execPath, [CLI, 'install', '--ids', 'superpowers,playwright-mcp', '--for', 'claude', '--os', 'linux', '--json']).toString());
  assert.strictEqual(out.dryRun, true);
  assert.deepStrictEqual(out.items.map((x) => x.id), ['superpowers', 'playwright-mcp']);
  assert.ok(out.next.length > 0);
  assert.strictEqual(out.catalogVersion, CAT.VERSION);
});

test('install --yes --json: 완료·실패·건너뜀을 JSON 으로, 로그는 stderr', () => {
  const real = (n) => execFileSync('bash', ['-c', `command -v ${n}`]).toString().trim();
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'bin-'));
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'home-'));
  for (const n of ['bash', 'mkdir', 'grep', 'head', 'tail', 'sort', 'cat', 'printf', 'tr', 'dirname', 'basename', 'mktemp']) fs.symlinkSync(real(n), path.join(bin, n));
  fs.symlinkSync(process.execPath, path.join(bin, 'node'));
  // claude 가짜: karpathy 설치만 실패, mcp 는 처음 등록
  fs.writeFileSync(path.join(bin, 'claude'), '#!/bin/bash\ncase "$*" in --version) echo "2.1.346 (Claude Code)";; *karpathy*) exit 1;; "mcp get"*) exit 1;; *) exit 0;; esac\n', { mode: 0o755 });
  fs.writeFileSync(path.join(bin, 'npx'), '#!/bin/bash\nexit 0\n', { mode: 0o755 });
  const r = require('node:child_process').spawnSync(process.execPath, [CLI, 'install', '--ids', 'superpowers,karpathy-skills,playwright-mcp', '--for', 'claude,grok', '--os', 'linux', '--yes', '--json'], { env: { PATH: bin, HOME: home }, cwd: home });
  const out = JSON.parse(r.stdout.toString());
  assert.strictEqual(r.status, 1);
  assert.strictEqual(out.exitCode, 1);
  assert.ok(out.done.some((x) => x.startsWith('Superpowers')), JSON.stringify(out));
  assert.ok(out.done.some((x) => x.startsWith('Playwright MCP')));
  assert.ok(out.failed.some((x) => x.startsWith('Karpathy Skills')));
  assert.ok(out.skipped.some((x) => x.why.includes('Grok')), JSON.stringify(out.skipped));
  assert.ok(r.stderr.toString().includes('결과'));
});
