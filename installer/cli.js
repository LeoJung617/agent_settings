#!/usr/bin/env node
/*
 * Claude 원클릭 세팅 · 명령줄 도구 (사람과 에이전트 공용, 의존성 없음)
 *
 *   node cli.js list [--json]
 *       카탈로그 항목과 작업 영역 목록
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
const DOCS = ['.md', '.pdf', '.docx', '.txt'];
const CODE = ['.js', '.ts', '.py'];

// 무닌 wings recommend 의 조건(if)을 평가합니다. 적힌 키를 모두 만족해야 참, any 는 하나만 참이면 됨
function holds(s, c) {
  if (!c) return true;
  if (c.any && !c.any.some((x) => holds(s, x))) return false;
  if (c.deps && !Object.keys(s.deps).some((d) => new RegExp(c.deps).test(d))) return false;
  if (c.exts && count(s, c.exts) < (c.min || 1)) return false;
  if (c.names && !c.names.every((n) => s.names.has(n))) return false;
  if (c.python && !s.py) return false;
  if (c.minFiles && s.files < c.minFiles) return false;
  if (c.docsHeavy && !(count(s, DOCS) >= 10 && count(s, DOCS) > count(s, CODE))) return false;
  return true;
}

/* 무닌 기준(wings record_as.loadout): area 는 profile 의 area 첫 값. 작업 영역이 없거나 area 가 없으면 null */
function loadoutArea(profileId) {
  const p = profileId && CAT.PROFILES.find((x) => x.id === profileId);
  return (p && Array.isArray(p.area) && p.area[0]) || null;
}

function recommend(dir, goal) {
  const s = scan(dir);
  const reasons = {}; const profiles = new Set(); const modes = new Set();
  const add = (id, why) => { (reasons[id] = reasons[id] || []).includes(why) || reasons[id].push(why); };
  CAT.ITEMS.filter((it) => it.tier === 'core').forEach((it) => add(it.id, CAT.WINGS.tiers.core));
  const R = CAT.RULES;
  for (const r of R.signals) {
    if (!holds(s, r.if)) continue;
    (r.profiles || []).forEach((p) => profiles.add(p));
    r.items.forEach((id) => add(id, r.why));
  }
  for (const k of R.keywords) {
    const re = new RegExp(k.pattern, 'i');
    const m = (goal && (goal.match(re) || null)) || null;
    const hit = m ? ['목표', m[0]] : (s.text.match(re) ? ['README', s.text.match(re)[0]] : null);
    if (!hit) continue;
    if (k.profile) profiles.add(k.profile); else if (k.mode) modes.add(k.mode);
    k.items.forEach((id) => add(id, `${hit[0]}에 “${hit[1]}” 언급`));
  }
  // 고른 작업 영역의 대표 항목도 넣되, 위험 배지가 있는 것은 근거가 따로 있을 때만
  const risky = (it) => it.flags.some((f) => R.riskyFlags.includes(f));
  for (const it of CAT.ITEMS) {
    if (it.tier !== 'pick' || reasons[it.id] || risky(it)) continue;
    const hit = it.profiles.find((p) => profiles.has(p));
    const mhit = (it.modes || []).find((m) => modes.has(m));
    if (hit) add(it.id, `작업 영역: ${CAT.PROFILES.find((p) => p.id === hit).name}`);
    else if (mhit) add(it.id, `모드: ${CAT.MODES.find((m) => m.id === mhit).name}`);
  }
  const ids = CAT.ITEMS.filter((it) => reasons[it.id]).map((it) => it.id);
  const chosen = new Set(Object.keys(reasons));
  const overlaps = R.overlaps.filter((o) => o.items.every((id) => chosen.has(id))).map((o) => o.note);
  // 무닌 기준: needs_reason 인 작업 영역은 사용자에게 이유를 받아 loadout 기록에 남겨야 함
  const needsReason = CAT.PROFILES.filter((p) => p.needs_reason && profiles.has(p.id)).map((p) => p.id);
  // 무닌 기준(wings record_as.loadout): loadout 기록의 area 는 고른 작업 영역(profile)의 area 첫 값
  const profile = [...profiles][0] || null;
  const area = loadoutArea(profile);
  return { dir: path.resolve(dir), catalogVersion: CAT.VERSION, standard: `${CAT.WINGS.standard} v${CAT.WINGS.version}`, scanned: s.files, profiles: [...profiles], modes: [...modes], profile, area, needsReason, overlaps, items: ids.map((id) => ({ id, name: CAT.ITEMS.find((x) => x.id === id).name, why: reasons[id] })) };
}

/* ---------- 출력 ---------- */
function list(json) {
  if (json) return console.log(JSON.stringify({ profiles: CAT.PROFILES, modes: CAT.MODES, items: CAT.ITEMS.map(({ steps, ...rest }) => rest) }, null, 2));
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
module.exports = { recommend, scan, detectOS, loadoutArea };
