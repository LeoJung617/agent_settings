#!/usr/bin/env node
/*
 * Agent Toolkit · AI 에이전트 원클릭 세팅 · 명령줄 도구 (사람과 에이전트 공용, 의존성 없음)
 * Claude Code, Codex(OpenAI), Gemini CLI(Google), Grok Build(xAI) 에 설치합니다.
 *
 *   node cli.js list [--json]
 *       카탈로그 항목과 작업 영역 목록
 *   node cli.js recommend [--dir 폴더] [--goal "하려는 일"] [--for ...] [--json]
 *       폴더를 훑어보고 작업 영역과 설치 항목을 근거와 함께 추천
 *   node cli.js script --ids a,b [--for auto|claude,codex,gemini,grok] [--os auto|windows|mac|linux|wsl] [--scope user|project] [--agent]
 *       설치 스크립트를 출력 (실행하지 않음)
 *   node cli.js install --ids a,b [--for ...] [--os ...] [--scope ...] [--yes] [--json]
 *       설치 스크립트를 만들어 바로 실행. 에이전트 모드(묻는 단계 제외)로 실행됩니다.
 *       --yes 가 없으면 무엇을 설치할지 보여 주고 멈춥니다.
 *       --json 이면 stdout 에 JSON 하나만 냅니다 (계획, 또는 --yes 와 함께 done·failed·skipped·next·exitCode).
 *       설치 로그는 stderr 로 갑니다.
 *
 *   --ids 대신 --recommended 를 주면 recommend 결과를 그대로 씁니다.
 *   --for 는 설치할 에이전트입니다. auto(기본)는 이 컴퓨터에 있는 claude·codex·gemini·grok 명령을 찾고, 없으면 claude.
 *   Claude Desktop·claude.ai 같은 채팅 앱은 설치 대상이 아닙니다. 앱에서는 커넥터를 직접 연결하세요 (guide.html).
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const CAT = require('./catalog.js');
const { generate, AGENTS } = require('./generator.js');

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

function onPath(cmd) {
  const exts = process.platform === 'win32' ? ['.cmd', '.exe', '.bat', '.ps1', ''] : [''];
  return (process.env.PATH || '').split(path.delimiter).some((d) => d && exts.some((x) => { try { return fs.statSync(path.join(d, cmd + x)).isFile(); } catch (e) { return false; } }));
}

// --for 값을 에이전트 목록으로. auto 는 설치된 CLI 를 찾고, 하나도 없으면 claude.
function agentsFor(v, a = {}) {
  if (a['no-code'] || v === 'none') return [];
  if (!v || v === true || v === 'auto') {
    const found = Object.keys(AGENTS).filter((k) => onPath(AGENTS[k].cli));
    return found.length ? found : ['claude'];
  }
  const list = String(v).split(',').map((x) => x.trim()).filter(Boolean);
  const bad = list.filter((x) => !AGENTS[x]);
  if (bad.length) { console.error(`모르는 에이전트: ${bad.join(', ')} (쓸 수 있는 것: ${Object.keys(AGENTS).join(', ')}, auto, none)`); process.exit(2); }
  return list;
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

// rules.yaml recommend 의 조건(if)을 평가합니다. 적힌 키를 모두 만족해야 참, any 는 하나만 참이면 됨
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

function recommend(dir, goal, agents) {
  const s = scan(dir);
  const reasons = {}; const profiles = new Set(); const modes = new Set();
  const add = (id, why) => { (reasons[id] = reasons[id] || []).includes(why) || reasons[id].push(why); };
  CAT.ITEMS.filter((it) => it.tier === 'core').forEach((it) => add(it.id, CAT.STANDARD.tiers.core));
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
  // 고른 에이전트에서 쓸 수 없는 항목은 추천에서 빼고 따로 알림 (설치 가능 여부)
  const works = (it) => !agents || !agents.length || !it.agents || agents.some((x) => it.agents.includes(x));
  const unsupported = CAT.ITEMS.filter((it) => reasons[it.id] && !works(it)).map((it) => ({ id: it.id, name: it.name, agents: it.agents }));
  unsupported.forEach((x) => delete reasons[x.id]);
  const ids = CAT.ITEMS.filter((it) => reasons[it.id]).map((it) => it.id);
  const chosen = new Set(Object.keys(reasons));
  const overlaps = R.overlaps.filter((o) => o.items.every((id) => chosen.has(id))).map((o) => o.note);
  // needs_reason 인 작업 영역은 사용자에게 이유를 받아 결과 보고에 남겨야 함
  const needsReason = CAT.PROFILES.filter((p) => p.needs_reason && profiles.has(p.id)).map((p) => p.id);
  const profile = [...profiles][0] || null;
  return { dir: path.resolve(dir), agents: agents || null, unsupported, catalogVersion: CAT.VERSION, standard: `${CAT.STANDARD.standard} v${CAT.STANDARD.version}`, scanned: s.files, profiles: [...profiles], modes: [...modes], profile, needsReason, overlaps, items: ids.map((id) => ({ id, name: CAT.ITEMS.find((x) => x.id === id).name, why: reasons[id] })) };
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
  if (a.recommended) return recommend(a.dir || process.cwd(), a.goal, agentsFor(a.for, a)).items.map((x) => x.id);
  const ids = String(a.ids || '').split(',').map((x) => x.trim()).filter(Boolean);
  const bad = ids.filter((id) => !CAT.ITEMS.some((it) => it.id === id));
  if (bad.length) { console.error(`모르는 항목: ${bad.join(', ')}\n목록: node cli.js list`); process.exit(2); }
  if (!ids.length) { console.error('--ids 또는 --recommended 가 필요합니다.'); process.exit(2); }
  return ids;
}

function options(a, agent) {
  return { os: !a.os || a.os === 'auto' ? detectOS() : a.os, agents: agentsFor(a.for, a), scope: a.scope === 'project' ? 'project' : 'user', ids: pickIds(a), agent };
}

// 설치 스크립트가 남긴 결과 파일(ok|fail|skip <탭> 이름) → { done, failed, skipped }
function readResult(file) {
  const out = { done: [], failed: [], skipped: [] };
  let text = '';
  try { text = fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''); } catch (e) { return { ...out, resultMissing: true }; }
  for (const line of text.split(/\r?\n/)) {
    const i = line.indexOf('\t'); if (i < 0) continue;
    const kind = line.slice(0, i); const v = line.slice(i + 1);
    if (kind === 'ok') out.done.push(v);
    else if (kind === 'fail') out.failed.push(v);
    else if (kind === 'skip') { const j = v.indexOf(' · '); out.skipped.push(j < 0 ? { name: v, why: '' } : { name: v.slice(0, j), why: v.slice(j + 3) }); }
  }
  return out;
}

function main() {
  const a = parseArgs(process.argv.slice(2));
  const cmd = a._[0];
  if (cmd === 'list') return list(!!a.json);
  if (cmd === 'recommend') {
    const r = recommend(a.dir || process.cwd(), a.goal, a.for ? agentsFor(a.for, a) : null);
    if (a.json) return console.log(JSON.stringify(r, null, 2));
    console.log(`${r.dir} (파일 ${r.scanned}개 확인)`);
    console.log(`작업 영역: ${r.profiles.map((p) => CAT.PROFILES.find((x) => x.id === p).name).join(', ') || '판단 근거 없음'}`);
    r.items.forEach((x) => console.log(`  ${x.id.padEnd(20)} ${x.name} — ${x.why.join(', ')}`));
    r.unsupported.forEach((x) => console.log(`  (제외) ${x.name} — ${r.agents.map((k) => AGENTS[k].name).join(', ')} 에서 못 씀`));
    console.log(`\n설치: node ${path.relative(process.cwd(), __filename)} install --ids ${r.items.map((x) => x.id).join(',')}${r.agents ? ' --for ' + r.agents.join(',') : ''} --yes`);
    return;
  }
  if (cmd === 'script') { const g = generate(options(a, !!a.agent), CAT); return process.stdout.write(g.script); }
  if (cmd === 'install') {
    const g = generate(options(a, true), CAT);
    const plan = { catalogVersion: CAT.VERSION, os: g.os, scope: g.scope, agents: g.agents, items: g.items.map((x) => ({ id: x.it.id, name: x.it.name })), notAutomatic: g.skipped.map((s) => ({ name: s.name, why: s.why })), next: g.next };
    // --json: stdout 에는 JSON 하나만. 설치 로그는 stderr 로 보냅니다.
    if (a.json && !a.yes) return console.log(JSON.stringify({ dryRun: true, ...plan }, null, 2));
    if (!a.json) {
      console.log(`설치 대상 (${g.os}, 범위 ${g.scope}, 에이전트 ${g.agents.map((k) => AGENTS[k].name).join(', ') || '없음'}): ${g.items.map((x) => x.it.name).join(', ') || '없음'}`);
      g.skipped.forEach((s) => console.log(`  자동 설치 제외: ${s.name} — ${s.why}`));
      if (!a.yes) { console.log('\n실행하려면 같은 명령에 --yes 를 붙이세요.'); return; }
    }
    const stamp = `${Date.now()}-${process.pid}`;
    const f = path.join(os.tmpdir(), `agent-setup-${stamp}.${g.shell === 'powershell' ? 'ps1' : 'sh'}`);
    const resultFile = path.join(os.tmpdir(), `agent-setup-${stamp}.result`);
    fs.writeFileSync(f, (g.shell === 'powershell' ? '\ufeff' : '') + g.script);
    const env = Object.assign({}, process.env, { AGENT_SETUP_RESULT: resultFile });
    const stdio = a.json ? ['ignore', process.stderr, process.stderr] : 'inherit';
    const r = g.shell === 'powershell'
      ? spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', f], { stdio, env })
      : spawnSync('bash', [f], { stdio, env });
    const code = r.status === null ? 1 : r.status;
    if (a.json) console.log(JSON.stringify({ ...plan, exitCode: code, ...readResult(resultFile) }, null, 2));
    try { fs.unlinkSync(resultFile); } catch (e) {}
    process.exit(code);
  }
  console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(2, 20).map((l) => l.replace(/^ \*\s?/, '')).join('\n'));
}

if (require.main === module) main();
module.exports = { recommend, scan, detectOS, agentsFor, readResult };
