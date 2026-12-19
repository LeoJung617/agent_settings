#!/usr/bin/env node
/*
 * 도구 목록(catalog/items.json, meta.json) + 기준(catalog/rules.yaml) → catalog.js (웹 화면·CLI가 읽는 파일)
 *
 *   node installer/build.js          검사 후 catalog.js 생성
 *   node installer/build.js --check  검사만, catalog.js 가 데이터와 다르면 실패
 *
 * 모든 원본은 이 저장소 installer/catalog/ 에 있습니다.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const yaml = require('./yaml-lite.js');

const DIR = path.join(__dirname, 'catalog');
const OUT = path.join(__dirname, 'catalog.js');
const PLUGIN = path.join(__dirname, '.claude-plugin', 'plugin.json');
const RELEASED = path.join(DIR, 'released.json');
const CHANGELOG = path.join(__dirname, '..', 'CHANGELOG.md');
const read = (f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));

const RULES_STANDARD = 'agent_toolkit.rules';
const RULES_VERSIONS = [1];
const RULES_FILE = 'rules.yaml';
const pickRules = (r) => ({ profiles: (r && r.profiles) || [], modes: (r && r.modes) || [], rules: (r && r.recommend) || {} });
const TIERS = ['core', 'pick'];

// 지금 플러그인 버전과 CHANGELOG.md 의 그 버전 날짜. 화면 위쪽 "v3.1.0 · 날짜 업데이트" 에 씁니다.
// CHANGELOG.md 에 "## 버전 — YYYY-MM-DD" 제목이 없으면 오류 (버전만 올리고 변경 내역을 빠뜨리지 않도록)
function release() {
  const { version } = JSON.parse(fs.readFileSync(PLUGIN, 'utf8'));
  const log = fs.existsSync(CHANGELOG) ? fs.readFileSync(CHANGELOG, 'utf8') : '';
  const esc = version.replace(/\./g, '\\.');
  const m = new RegExp(`^## ${esc} — (\\d{4}-\\d{2}-\\d{2})\\s*$`, 'm').exec(log);
  const top = /^## (\S+) — /m.exec(log);
  const errs = [];
  if (!m) errs.push(`CHANGELOG.md 에 지금 버전(${version})의 "## ${version} — YYYY-MM-DD" 항목이 없습니다`);
  else if (top && top[1] !== version) errs.push(`CHANGELOG.md 맨 위 항목(${top[1]})이 지금 버전(${version})이 아닙니다`);
  return { version, date: m ? m[1] : null, errs };
}

// rules.yaml 의 자원 종류(resource_types) 중 무엇인지. items.json 에 type 이 있으면 그 값을 씁니다.
function typeOf(it) {
  if (it.type) return it.type;
  const ops = (it.steps || []).map((s) => s.op);
  if (ops.includes('plugin')) return 'plugin';
  if (ops.some((o) => o === 'mcp' || o === 'mcphttp')) return 'mcp';
  if (ops.some((o) => o === 'skills' || o === 'clone')) return 'skill';
  return 'setting';
}

function load() {
  const std = yaml.parse(fs.readFileSync(path.join(DIR, RULES_FILE), 'utf8'));
  return { items: read('items.json'), meta: read('meta.json'), ...pickRules(std), std };
}

const OPS = new Set(['plugin', 'mcp', 'mcphttp', 'skills', 'clone', 'run']);
// 항목·단계에 쓸 수 있는 키. 오타(예: profile, agent)를 잡습니다. 뜻은 catalog/README.md
const ITEM_KEYS = new Set(['no', 'id', 'name', 'cat', 'tier', 'type', 'line', 'what', 'use', 'repo', 'profiles', 'modes', 'needs', 'flags', 'agents', 'steps', 'after', 'connector']);
const STEP_KEYS = new Set(['op', 'agents', 'name', 'src', 'id', 'gext', 'label', 'sh', 'ps', 'interactive', 'why', 'args', 'cmd', 'url', 'repo', 'from', 'match', 'to']);
// 설치 대상 에이전트. generator.js 의 AGENTS 와 같아야 합니다 (테스트가 확인). 이름·회사는 rules.yaml engines 에서 읽습니다.
const AGENT_IDS = ['claude', 'codex', 'gemini', 'grok'];

// 데이터가 서로, 그리고 기준(rules.yaml)과 맞는지 검사합니다. 문제 목록을 돌려줍니다.
function validate({ items, profiles, modes = [], meta, rules, std }) {
  const errs = [];
  const at0 = `catalog/${RULES_FILE}`;
  if (!Array.isArray(items)) { errs.push('도구 목록(items)이 배열이 아님'); return errs; }
  if (!std || std.standard !== RULES_STANDARD || !RULES_VERSIONS.includes(std.version)) errs.push(`${at0}: standard 가 ${RULES_STANDARD} 가 아니거나 모르는 버전 ${std && std.version} (아는 버전 ${RULES_VERSIONS.join(', ')})`);
  else if (!(Array.isArray(std.profiles) && std.recommend)) errs.push(`${at0}: profiles·recommend 가 없음`);
  const wflags = (std && std.flags) || {};
  const types = (std && std.resource_types) || [];
  const engines = (std && Array.isArray(std.engines) && std.engines) || [];
  AGENT_IDS.forEach((a) => {
    const e = engines.find((x) => x && x.id === a);
    if (!e || !e.product || !e.company) errs.push(`${at0}: engines 에 ${a} (product, company)가 없음`);
  });
  TIERS.forEach((t) => wflags[t] || errs.push(`${at0}: flags 에 ${t} 가 없음`));
  const badge = (f) => f in wflags && !TIERS.includes(f);
  Object.keys(meta.flagTips || {}).forEach((f) => badge(f) || errs.push(`meta.json flagTips: 기준에 없는 배지 ${f}`));
  // 화면 글은 meta.json 이 맡습니다. 기준에 새 종류·배지·에이전트를 더하면 화면 글도 같이 채워야 화면이 그대로 유지됩니다.
  Object.keys(meta.flagWarns || {}).forEach((f) => badge(f) || errs.push(`meta.json flagWarns: 기준에 없는 배지 ${f}`));
  ((rules && rules.riskyFlags) || []).forEach((f) => { const w = (meta.flagWarns || {})[f]; if (!(w && w.title && w.text)) errs.push(`meta.json flagWarns: 주의 배지 ${f} 의 title·text 가 없음 (설치 요약에 뜰 문구)`); });
  types.forEach((t) => { const x = (meta.types || {})[t]; if (!(x && x.name && x.desc)) errs.push(`meta.json types: 자원 종류 ${t} 의 name·desc 가 없음`); });
  Object.keys(meta.types || {}).forEach((t) => types.includes(t) || errs.push(`meta.json types: 기준에 없는 자원 종류 ${t}`));
  AGENT_IDS.forEach((a) => { const g = (meta.engineGuide || {})[a]; if (!(g && g.attach && g.call && g.installNote)) errs.push(`meta.json engineGuide: ${a} 의 attach·call·installNote 가 없음`); });
  errs.push(...checkHealth(meta.health));
  const ids = new Set();
  const pids = new Set(profiles.map((p) => p.id));
  const mids = new Set(modes.map((m) => m.id));
  profiles.forEach((p) => (p.flags || []).forEach((f) => badge(f) || errs.push(`${at0} profiles ${p.id}: 기준에 없는 배지 ${f}`)));
  const nos = new Set();
  for (const it of items) {
    const at = `items.json ${it.id || '(id 없음)'}`;
    Object.keys(it).forEach((k) => ITEM_KEYS.has(k) || errs.push(`${at}: 모르는 키 ${k} (catalog/README.md 참고)`));
    if (!/^[a-z0-9][a-z0-9-]*$/.test(it.id || '')) errs.push(`${at}: id 는 소문자·숫자·하이픈만`);
    if (ids.has(it.id)) errs.push(`${at}: id 중복`);
    ids.add(it.id);
    if (nos.has(it.no)) errs.push(`${at}: 번호 ${it.no} 중복`);
    nos.add(it.no);
    for (const k of ['name', 'cat', 'line', 'what', 'use', 'repo']) if (!it[k]) errs.push(`${at}: ${k} 없음`);
    if (!TIERS.includes(it.tier)) errs.push(`${at}: tier 는 core 또는 pick`);
    if (!types.includes(typeOf(it))) errs.push(`${at}: 기준에 없는 자원 종류 ${typeOf(it)}`);
    (it.profiles || []).forEach((p) => pids.has(p) || errs.push(`${at}: 모르는 작업 영역 ${p}${mids.has(p) ? ' (모드이므로 modes 에 넣으세요)' : ''}`));
    (it.modes || []).forEach((m) => mids.has(m) || errs.push(`${at}: 모르는 모드 ${m}`));
    (it.flags || []).forEach((f) => badge(f) || errs.push(`${at}: 기준에 없는 배지 ${f}`));
    (it.needs || []).forEach((n) => meta.needs[n] || errs.push(`${at}: 모르는 준비물 ${n}`));
    const agentList = (where, v) => {
      if (v === undefined) return;
      if (!Array.isArray(v) || !v.length) errs.push(`${at}: ${where} agents 는 비어 있지 않은 배열`);
      else v.forEach((x) => AGENT_IDS.includes(x) || errs.push(`${at}: ${where} 모르는 에이전트 ${x} (아는 것: ${AGENT_IDS.join(', ')})`));
    };
    agentList('', it.agents);
    (it.steps || []).forEach((s, i) => {
      if (!OPS.has(s.op)) errs.push(`${at}: steps[${i}] 모르는 op ${s.op}`);
      Object.keys(s).forEach((k) => STEP_KEYS.has(k) || errs.push(`${at}: steps[${i}] 모르는 키 ${k}`));
      agentList(`steps[${i}]`, s.agents);
      if (s.agents && it.agents && s.agents.some((x) => !it.agents.includes(x))) errs.push(`${at}: steps[${i}] 의 agents 가 항목 agents 밖에 있음`);
      if (s.gext !== undefined && (s.op !== 'plugin' || !/^https:\/\//.test(s.gext))) errs.push(`${at}: steps[${i}] gext 는 plugin 단계의 https 저장소 주소`);
      if (s.op === 'plugin' && !(s.name && s.src && s.id)) errs.push(`${at}: plugin 단계에는 name, src, id 가 필요`);
      if (s.op === 'run' && !(s.label && s.sh && (s.ps || s.ps === null))) errs.push(`${at}: run 단계에는 label, sh, ps(없으면 null) 가 필요`);
    });
    if (!Array.isArray(it.steps)) errs.push(`${at}: steps 배열 없음`);
  }
  const ref = (where, id) => ids.has(id) || errs.push(`추천 규칙 ${where}: 없는 항목 ${id}`);
  (rules.overlaps || []).forEach((o, i) => o.items.forEach((id) => ref(`overlaps[${i}]`, id)));
  (rules.signals || []).forEach((s, i) => {
    s.items.forEach((id) => ref(`signals[${i}] "${s.why}"`, id));
    (s.profiles || []).forEach((p) => pids.has(p) || errs.push(`추천 규칙 signals[${i}]: 모르는 작업 영역 ${p}`));
  });
  (rules.keywords || []).forEach((k, i) => {
    k.items.forEach((id) => ref(`keywords[${i}]`, id));
    if (k.profile ? !pids.has(k.profile) : !mids.has(k.mode)) errs.push(`추천 규칙 keywords[${i}]: 모르는 작업 영역·모드 ${k.profile || k.mode}`);
    try { new RegExp(k.pattern, 'i'); } catch (e) { errs.push(`추천 규칙 keywords[${i}]: 잘못된 정규식`); }
  });
  (rules.riskyFlags || []).forEach((f) => badge(f) || errs.push(`추천 규칙 riskyFlags: 기준에 없는 배지 ${f}`));
  return errs;
}

// 건강 점수 기준(meta.json health). 채점은 watch/scan.js 가 하고, 화면은 label·rule 글을 그대로 보여 줍니다.
// 숫자(days, min, ratio)를 바꾸고 글을 안 고치면 화면과 채점이 어긋나므로 글에 그 숫자가 있는지 봅니다.
const HEALTH_CHECKS = { alive: [], recent: ['days'], stars: ['min'], issues: ['days', 'ratio'], license: [] };
function checkHealth(h) {
  const errs = [];
  const list = (h && h.checks) || [];
  if (!list.length) return ['meta.json health.checks 가 없음 (건강 점수 기준)'];
  const seen = list.map((c) => c.id);
  Object.keys(HEALTH_CHECKS).forEach((id) => seen.includes(id) || errs.push(`meta.json health: 기준 ${id} 가 없음`));
  for (const c of list) {
    const at = `meta.json health ${c.id}`;
    if (!(c.id in HEALTH_CHECKS)) { errs.push(`${at}: 모르는 기준 (아는 것: ${Object.keys(HEALTH_CHECKS).join(', ')})`); continue; }
    if (!c.label || !c.rule) errs.push(`${at}: label·rule 이 없음`);
    for (const k of HEALTH_CHECKS[c.id]) {
      if (typeof c[k] !== 'number') { errs.push(`${at}: ${k} 숫자가 없음`); continue; }
      const shown = k === 'ratio' ? (c[k] === 0.5 ? '절반' : `${Math.round(c[k] * 100)}%`) : c[k].toLocaleString('en-US');
      if (!String(c.rule).includes(shown)) errs.push(`${at}: rule 글에 ${k} 값(${shown})이 없음`);
    }
  }
  return errs;
}

function render(data) {
  const { std, meta } = data;
  const FLAGS = {};
  for (const [f, label] of Object.entries(std.flags)) if (!TIERS.includes(f)) FLAGS[f] = { label, tip: (meta.flagTips || {})[f] || label, ...((meta.flagWarns || {})[f] ? { warn: meta.flagWarns[f] } : {}) };
  const body = {
    PROFILES: data.profiles,
    MODES: data.modes,
    FLAGS,
    NEEDS: meta.needs,
    ITEMS: data.items.map((it) => ({ ...it, type: typeOf(it) })),
    RULES: data.rules,
    TYPES: Object.fromEntries((std.resource_types || []).map((t) => [t, (meta.types || {})[t] || { name: t, desc: '' }])),
    ENGINES: (std.engines || []).map((e) => ({ id: e.id, label: e.label, product: e.product, company: e.company, ...((meta.engineGuide || {})[e.id] || {}) })),
    HEALTH: meta.health,
    OFFICIAL: meta.official,
    source: meta.source,
    STANDARD: {
      standard: std.standard,
      version: std.version,
      tiers: { core: std.flags.core, pick: std.flags.pick },
    },
  };
  const json = JSON.stringify(body, null, 2);
  const rel = release();
  const version = crypto.createHash('sha256').update(json).digest('hex').slice(0, 12);
  return `/* 자동 생성 파일입니다. 직접 고치지 마세요.
 * 원본: installer/catalog/ → node installer/build.js
 * 데이터 버전: ${version}
 */
(function (root) {
  const CATALOG = ${json.replace(/\n/g, '\n  ')};
  CATALOG.VERSION = '${version}';
  CATALOG.RELEASE = ${JSON.stringify({ version: rel.version, date: rel.date })};
  if (typeof module === 'object' && module.exports) module.exports = CATALOG;
  else root.CATALOG = CATALOG;
})(typeof globalThis !== 'undefined' ? globalThis : this);
`;
}

function main() {
  const data = load();
  const errs = validate(data).concat(release().errs);
  if (errs.length) { console.error('카탈로그 데이터 오류:\n  ' + errs.join('\n  ')); process.exit(1); }
  const out = render(data);
  if (process.argv.includes('--check')) {
    const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (cur !== out) { console.error('catalog.js 가 데이터(catalog/)와 다릅니다. node installer/build.js 를 실행하세요.'); process.exit(1); }
    console.log(`카탈로그 정상 (${data.items.length}개)`);
    return;
  }
  fs.writeFileSync(OUT, out);
  console.log(`catalog.js 생성 (${data.items.length}개 항목)`);
  // 플러그인 버전마다 어떤 목록을 담았는지 기록합니다. 설치한 사람은 플러그인 버전이 올라야 새 목록을 받습니다.
  const { version: pv } = JSON.parse(fs.readFileSync(PLUGIN, 'utf8'));
  const rel = JSON.parse(fs.readFileSync(RELEASED, 'utf8'));
  const cv = out.match(/CATALOG\.VERSION = '([0-9a-f]+)'/)[1];
  if (!rel[pv]) { rel[pv] = cv; fs.writeFileSync(RELEASED, JSON.stringify(rel, null, 2) + '\n'); console.log(`released.json: ${pv} = ${cv}`); }
  else if (rel[pv] !== cv) console.error(`주의: 목록이 바뀌었는데 플러그인 버전(${pv})이 그대로입니다. installer/.claude-plugin/plugin.json 의 version 을 올리고 build.js 를 다시 실행하세요.`);
}

if (require.main === module) main();
module.exports = { load, validate, checkHealth, HEALTH_CHECKS, release, render, typeOf, AGENT_IDS, RULES_FILE, ITEM_KEYS, STEP_KEYS };
