#!/usr/bin/env node
/*
 * Claude 원클릭 세팅 · 명령줄 도구 (사람과 에이전트 공용, 의존성 없음)
 *
 *   node cli.js list [--json]
 *       34개 항목과 작업 영역 목록
 *   node cli.js recommend [--dir 폴더] [--goal "하려는 일"] [--json]
 *       폴더를 훑어보고 작업 영역과 설치 항목을 근거와 함께 추천
 *   node cli.js script --ids a,b [--os auto|windows|mac|linux|wsl] [--scope user|project] [--desktop] [--no-code] [--agent]
 *       설치 스크립트를 출력 (실행하지 않음)
 *   node cli.js install --ids a,b [--os ...] [--scope ...] [--desktop] [--yes]
 *       설치 스크립트를 만들어 바로 실행. 에이전트 모드(묻는 단계 제외)로 실행됩니다.
 *       --yes 가 없으면 무엇을 설치할지 보여 주고 멈춥니다.
 *
 *   --ids 대신 --recommended 를 주면 recommend 결과를 그대로 씁니다.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const CAT = require('./catalog.js');
const { generate } = require('./generator.js');

function parseArgs(argv) {
  const a = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i];
    if (!t.startsWith('--')) { a._.push(t); continue; }
    const k = t.slice(2);
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith('--')) { a[k] = next; i++; } else a[k] = true;
  }
  return a;
}

function detectOS() {
  if (process.platform === 'win32') return 'windows';
  if (process.platform === 'darwin') return 'mac';
  try { if (/microsoft/i.test(fs.readFileSync('/proc/version', 'utf8'))) return 'wsl'; } catch (e) {}
  return 'linux';
}

/* ---------- 프로젝트 분석 ---------- */
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', 'venv', '.venv', '__pycache__', 'target', '.cache', 'coverage']);
function scan(dir, limit = 4000) {
  const exts = {}; const names = new Set(); let files = 0;
  const walk = (d, depth) => {
    if (files >= limit || depth > 6) return;
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    for (const e of ents) {
      if (files >= limit) return;
      if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) { names.add(e.name + '/'); walk(path.join(d, e.name), depth + 1); } }
      else if (e.isFile()) { files++; names.add(e.name); const x = path.extname(e.name).toLowerCase(); exts[x] = (exts[x] || 0) + 1; }
    }
  };
  walk(dir, 0);
  const read = (f) => { try { return fs.readFileSync(path.join(dir, f), 'utf8'); } catch (e) { return ''; } };
  let deps = {};
  try { const pj = JSON.parse(read('package.json') || '{}'); deps = Object.assign({}, pj.dependencies, pj.devDependencies); } catch (e) {}
  const py = read('requirements.txt') + read('pyproject.toml');
  const docs = ['README.md', 'readme.md', 'README', 'CLAUDE.md', 'AGENTS.md'].map(read).join('\n');
  return { files, exts, names, deps, py, text: docs };
}

const count = (s, list) => list.reduce((n, x) => n + (s.exts[x] || 0), 0);
const hasDep = (s, re) => Object.keys(s.deps).some((d) => re.test(d));

// 신호 → 작업 영역·항목. 각 규칙은 근거 문장을 남깁니다.
const RULES = [
  { when: (s) => Object.keys(s.deps).length > 0 || s.py || count(s, ['.js', '.ts', '.tsx', '.jsx', '.py', '.go', '.rs', '.java', '.kt', '.swift', '.rb', '.php', '.cs']) >= 5,
    why: '소스 코드가 있음', profiles: ['dev'], ids: ['ponytail', 'security-audit'] },
  { when: (s) => hasDep(s, /^(react|next|vue|nuxt|svelte|@sveltejs\/kit|vite|astro|@angular\/core|solid-js)$/) || count(s, ['.html', '.css', '.tsx', '.jsx', '.vue', '.svelte']) >= 3,
    why: '웹 화면 코드가 있음', profiles: ['dev'], ids: ['playwright-mcp', 'unslop'] },
  { when: (s) => s.names.has('tsconfig.json') || hasDep(s, /^typescript$/), why: 'TypeScript 프로젝트', ids: ['mattpocock-skills'] },
  { when: (s) => hasDep(s, /playwright/), why: 'Playwright를 이미 씀', ids: ['playwright-mcp'] },
  { when: (s) => hasDep(s, /supabase/) || s.names.has('supabase/'), why: 'Supabase를 씀', ids: ['supabase-mcp'] },
  { when: (s) => hasDep(s, /remotion/), why: 'Remotion 영상 프로젝트', profiles: ['creative'], ids: ['remotion'] },
  { when: (s) => count(s, ['.blend']) > 0, why: '블렌더 파일(.blend)이 있음', profiles: ['creative'], ids: ['blender-mcp'] },
  { when: (s) => count(s, ['.mp4', '.mov', '.webm', '.mkv']) > 0, why: '영상 파일이 있음', profiles: ['creative'], ids: ['hyperframes'] },
  { when: (s) => count(s, ['.wav', '.mp3', '.ogg']) >= 3, why: '오디오 파일이 여러 개 있음', profiles: ['creative'], ids: ['earshot'] },
  { when: (s) => s.files >= 300, why: '파일이 많음(${n}개)', ids: ['graphify', 'claude-mem'] },
  { when: (s) => count(s, ['.md', '.pdf', '.docx', '.txt']) >= 10 && count(s, ['.md', '.pdf', '.docx', '.txt']) > count(s, ['.js', '.ts', '.py']),
    why: '문서 위주 폴더', profiles: ['plan'], ids: ['egm', 'graphify'] },
];
// 목표 문장·README 키워드 → 작업 영역
const WORDS = [
  [/설계|기획|명세|스펙|spec|design doc|prd/i, 'plan', ['egm']],
  [/리서치|조사|트렌드|research|trend|뉴스/i, 'research', ['last30days', 'agent-reach']],
  [/영상|비디오|video|애니메이션|animation|모션|3d|블렌더|blender|효과음|sound/i, 'creative', []],
  [/seo|검색 최적화|마케팅|marketing|블로그|blog|랜딩/i, 'marketing', ['claude-seo']],
  [/인스타|instagram|릴스|reels|sns/i, 'marketing', ['instagram']],
  [/창업|스타트업|startup|사업|비즈니스|business|아이디어 검증/i, 'biz', ['founder-skill']],
  [/이력서|구직|채용|취업|resume|job/i, 'biz', ['career-ops']],
  [/토큰|비용|cost|token|절약/i, 'saver', ['caveman']],
  [/리버스|reverse|바이너리|binary|분석해서 재현|clone/i, 'reverse', []],
  [/웹|앱|개발|코딩|프론트|백엔드|페이지|사이트|api|web|app|site|frontend|backend/i, 'dev', []],
];

function recommend(dir, goal) {
  const s = scan(dir);
  const reasons = {}; const profiles = new Set();
  const add = (id, why) => { (reasons[id] = reasons[id] || []).includes(why) || reasons[id].push(why); };
  CAT.ITEMS.filter((it) => it.tier === 'core').forEach((it) => add(it.id, '공통 필수'));
  for (const r of RULES) {
    if (!r.when(s)) continue;
    const why = r.why.replace('${n}', s.files);
    (r.profiles || []).forEach((p) => profiles.add(p));
    r.ids.forEach((id) => add(id, why));
  }
  const text = (goal || '') + '\n' + s.text;
  for (const [re, prof, ids] of WORDS) {
    const src = goal && re.test(goal) ? '목표' : re.test(s.text) ? 'README' : null;
    if (!src) continue;
    profiles.add(prof);
    ids.forEach((id) => add(id, `${src}에 “${text.match(re)[0]}” 언급`));
  }
  // 고른 작업 영역의 대표 항목도 넣되, 위험 배지(훅·유료·약관·서버)가 있는 것은 근거가 따로 있을 때만
  const risky = (it) => it.flags.some((f) => ['hooks', 'paid', 'terms', 'server', 'remote'].includes(f));
  for (const it of CAT.ITEMS) {
    if (it.tier !== 'pick' || reasons[it.id] || risky(it)) continue;
    const hit = it.profiles.find((p) => profiles.has(p));
    if (hit) add(it.id, `작업 영역: ${CAT.PROFILES.find((p) => p.id === hit).name}`);
  }
  const ids = CAT.ITEMS.filter((it) => reasons[it.id]).map((it) => it.id);
  return { dir: path.resolve(dir), scanned: s.files, profiles: [...profiles], items: ids.map((id) => ({ id, name: CAT.ITEMS.find((x) => x.id === id).name, why: reasons[id] })) };
}

/* ---------- 출력 ---------- */
function list(json) {
  if (json) return console.log(JSON.stringify({ profiles: CAT.PROFILES, items: CAT.ITEMS.map(({ steps, ...rest }) => rest) }, null, 2));
  for (const it of CAT.ITEMS) {
    console.log(`${it.id.padEnd(20)} ${it.tier === 'core' ? '[필수] ' : ''}${it.name} · ${it.line}`);
    console.log(`${''.padEnd(20)} ${it.what}`);
  }
}

function pickIds(a) {
  if (a.recommended) return recommend(a.dir || process.cwd(), a.goal).items.map((x) => x.id);
  const ids = String(a.ids || '').split(',').map((x) => x.trim()).filter(Boolean);
  const bad = ids.filter((id) => !CAT.ITEMS.some((it) => it.id === id));
  if (bad.length) { console.error(`모르는 항목: ${bad.join(', ')}\n목록: node cli.js list`); process.exit(2); }
  if (!ids.length) { console.error('--ids 또는 --recommended 가 필요합니다.'); process.exit(2); }
  return ids;
}

function options(a, agent) {
  return { os: !a.os || a.os === 'auto' ? detectOS() : a.os, code: !a['no-code'], desktop: !!a.desktop, scope: a.scope === 'project' ? 'project' : 'user', ids: pickIds(a), agent };
}

function main() {
  const a = parseArgs(process.argv.slice(2));
  const cmd = a._[0];
  if (cmd === 'list') return list(!!a.json);
  if (cmd === 'recommend') {
    const r = recommend(a.dir || process.cwd(), a.goal);
    if (a.json) return console.log(JSON.stringify(r, null, 2));
    console.log(`${r.dir} (파일 ${r.scanned}개 확인)`);
    console.log(`작업 영역: ${r.profiles.map((p) => CAT.PROFILES.find((x) => x.id === p).name).join(', ') || '판단 근거 없음'}`);
    r.items.forEach((x) => console.log(`  ${x.id.padEnd(20)} ${x.name} — ${x.why.join(', ')}`));
    console.log(`\n설치: node ${path.relative(process.cwd(), __filename)} install --ids ${r.items.map((x) => x.id).join(',')} --yes`);
    return;
  }
  if (cmd === 'script') { const g = generate(options(a, !!a.agent), CAT); return process.stdout.write(g.script); }
  if (cmd === 'install') {
    const g = generate(options(a, true), CAT);
    console.log(`설치 대상 (${g.os}, 범위 ${g.scope}): ${g.items.map((x) => x.it.name).join(', ') || '없음'}`);
    g.skipped.forEach((s) => console.log(`  자동 설치 제외: ${s.name} — ${s.why}`));
    if (!a.yes) { console.log('\n실행하려면 같은 명령에 --yes 를 붙이세요.'); return; }
    const f = path.join(os.tmpdir(), `claude-setup-${Date.now()}.${g.shell === 'powershell' ? 'ps1' : 'sh'}`);
    fs.writeFileSync(f, (g.shell === 'powershell' ? '﻿' : '') + g.script);
    const r = g.shell === 'powershell'
      ? spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', f], { stdio: 'inherit' })
      : spawnSync('bash', [f], { stdio: 'inherit' });
    process.exit(r.status === null ? 1 : r.status);
  }
  console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(2, 17).map((l) => l.replace(/^ \*\s?/, '')).join('\n'));
}

if (require.main === module) main();
module.exports = { recommend, scan, detectOS };
