#!/usr/bin/env node
/*
 * 도구 목록(catalog/*.json) + 무닌 기준(standards/wings.yaml) → catalog.js (웹 화면·CLI가 읽는 파일)
 *
 *   node installer/build.js          검사 후 catalog.js 생성
 *   node installer/build.js --check  검사만, catalog.js 가 데이터와 다르면 실패
 *
 * 기준과 도구 목록은 모두 무닌(muninn 저장소 standards/wings/)이 정합니다. 이 저장소는 따라가기만 합니다.
 *   standards/wings.yaml  무닌 wings 사본 (자원 종류·배지·역할·모델·엔진)
 *   standards/agent_settings.yaml  무닌 services/agent_settings.yaml 사본 (작업 영역·모드·추천 규칙, wings v4 부터)
 *   standards/tools.json  무닌 도구 목록 사본 (있으면 이것을 씀)
 *   catalog/items.json, catalog/meta.json  무닌에 도구 목록이 생기기 전까지 쓰는 이전 목록
 * 사본은 직접 고치지 않고 node installer/sync.js pull <muninn 폴더> 로 가져옵니다.
 * 작업 영역(profiles), 모드(modes), 추천 규칙(recommend)은 wings v3 에서는 wings 에서,
 * wings v4 부터는 무닌 standards/services/agent_settings.yaml 에서 읽습니다.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const yaml = require('./yaml-lite.js');

const DIR = path.join(__dirname, 'catalog');
const STD = path.join(__dirname, 'standards');
const OUT = path.join(__dirname, 'catalog.js');
const read = (f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const readStd = (f) => fs.readFileSync(path.join(STD, f), 'utf8');

const WINGS_VERSIONS = [3, 4]; // v3: profiles·modes·recommend 가 wings 안. v4: 그것들이 services/agent_settings.yaml 로 나감
const SERVICE_STANDARD = 'muninn.services.agent_settings';
const SERVICE_VERSIONS = [1];
const SERVICE_FILE = 'agent_settings.yaml'; // 무닌 standards/services/agent_settings.yaml 의 사본 이름
// 작업 영역·모드·추천 규칙을 어디서 읽는지: wings v4 부터는 서비스 파일, 그 전에는 wings
const rulesSource = (wings, service) => ((wings && wings.version >= 4) ? service : wings) || {};
const pickRules = (wings, service) => {
  const r = rulesSource(wings, service);
  return { profiles: r.profiles || [], modes: r.modes || [], rules: r.recommend || {} };
};
const TIERS = ['core', 'pick'];
const TOOLS_VERSIONS = [1, 2]; // v2: 항목·단계의 agents, plugin 단계의 gext (Claude 밖 에이전트 지원)

// 무닌 wings 의 자원 종류(resource_types) 중 무엇인지. items.json 에 type 이 있으면 그 값을 씁니다.
function typeOf(it) {
  if (it.type) return it.type;
  const ops = (it.steps || []).map((s) => s.op);
  if (ops.includes('plugin')) return 'plugin';
  if (ops.some((o) => o === 'mcp' || o === 'mcphttp')) return 'mcp';
  if (ops.some((o) => o === 'skills' || o === 'clone')) return 'skill';
  return 'setting';
}

function load() {
  const wings = yaml.parse(readStd('wings.yaml'));
  const source = JSON.parse(readStd('SOURCE.json'));
  const service = fs.existsSync(path.join(STD, SERVICE_FILE)) ? yaml.parse(readStd(SERVICE_FILE)) : null;
  const toolsFile = path.join(STD, 'tools.json');
  let items, meta, tools = null;
  if (fs.existsSync(toolsFile)) {
    tools = JSON.parse(fs.readFileSync(toolsFile, 'utf8'));
    items = tools.items;
    meta = { source: tools.source, official: tools.official, flagTips: tools.flagTips || {}, needs: tools.needs || {} };
  } else {
    items = read('items.json');
    meta = read('meta.json');
  }
  return { items, meta, tools, ...pickRules(wings, service), wings, service, source };
}

const OPS = new Set(['plugin', 'mcp', 'mcphttp', 'skills', 'clone', 'run']);
// 설치 대상 에이전트. generator.js 의 AGENTS 와 같아야 합니다 (테스트가 확인). 이름·회사는 무닌 wings engines 에서 읽습니다.
const AGENT_IDS = ['claude', 'codex', 'gemini', 'grok'];

// 데이터가 서로, 그리고 무닌 기준과 맞는지 검사합니다. 문제 목록을 돌려줍니다.
function validate({ items, profiles, modes = [], meta, rules, wings, service, tools }) {
  const errs = [];
  if (tools && (tools.standard !== 'muninn.wings.tools' || !TOOLS_VERSIONS.includes(tools.version))) errs.push(`standards/tools.json: standard 가 muninn.wings.tools 가 아니거나 모르는 버전 ${tools.version} (아는 버전 ${TOOLS_VERSIONS.join(', ')})`);
  if (!Array.isArray(items)) { errs.push('도구 목록(items)이 배열이 아님'); return errs; }
  if (!wings || wings.standard !== 'muninn.wings') errs.push('standards/wings.yaml: standard 가 muninn.wings 가 아님');
  else if (!WINGS_VERSIONS.includes(wings.version)) errs.push(`standards/wings.yaml: 모르는 버전 ${wings.version} (아는 버전 ${WINGS_VERSIONS.join(', ')}). 도구를 먼저 고쳐야 합니다`);
  const wflags = (wings && wings.flags) || {};
  const types = (wings && wings.resource_types) || [];
  const engines = (wings && Array.isArray(wings.engines) && wings.engines) || [];
  AGENT_IDS.forEach((a) => {
    const e = engines.find((x) => x && x.id === a);
    if (!e || !e.product || !e.company) errs.push(`standards/wings.yaml: engines 에 ${a} (product, company)가 없음`);
  });
  TIERS.forEach((t) => wflags[t] || errs.push(`standards/wings.yaml: flags 에 ${t} 가 없음`));
  const badge = (f) => f in wflags && !TIERS.includes(f);
  Object.keys(meta.flagTips || {}).forEach((f) => badge(f) || errs.push(`meta.json flagTips: 무닌 기준에 없는 배지 ${f}`));
  const ids = new Set();
  const pids = new Set(profiles.map((p) => p.id));
  const mids = new Set(modes.map((m) => m.id));
  if (wings && wings.standard === 'muninn.wings') {
    if (wings.version >= 4) {
      if (!service) errs.push(`standards/${SERVICE_FILE}: 없음 (wings v4 부터 작업 영역·모드·추천 규칙은 무닌 standards/services/agent_settings.yaml 에 있음)`);
      else {
        if (service.standard !== SERVICE_STANDARD || !SERVICE_VERSIONS.includes(service.version)) errs.push(`standards/${SERVICE_FILE}: standard 가 ${SERVICE_STANDARD} 가 아니거나 모르는 버전 ${service.version} (아는 버전 ${SERVICE_VERSIONS.join(', ')})`);
        if (!(Array.isArray(service.profiles) && service.recommend)) errs.push(`standards/${SERVICE_FILE}: profiles·recommend 가 없음`);
      }
    } else if (!(Array.isArray(wings.profiles) && wings.recommend)) errs.push('standards/wings.yaml: profiles·recommend 가 없음 (wings v3 이상 필요)');
  }
  profiles.forEach((p) => (p.flags || []).forEach((f) => badge(f) || errs.push(`wings profiles ${p.id}: 무닌 기준에 없는 배지 ${f}`)));
  const nos = new Set();
  for (const it of items) {
    const at = `items.json ${it.id || '(id 없음)'}`;
    if (!/^[a-z0-9][a-z0-9-]*$/.test(it.id || '')) errs.push(`${at}: id 는 소문자·숫자·하이픈만`);
    if (ids.has(it.id)) errs.push(`${at}: id 중복`);
    ids.add(it.id);
    if (nos.has(it.no)) errs.push(`${at}: 번호 ${it.no} 중복`);
    nos.add(it.no);
    for (const k of ['name', 'cat', 'line', 'what', 'use', 'repo']) if (!it[k]) errs.push(`${at}: ${k} 없음`);
    if (!TIERS.includes(it.tier)) errs.push(`${at}: tier 는 core 또는 pick (무닌 기준)`);
    if (!types.includes(typeOf(it))) errs.push(`${at}: 무닌 기준에 없는 자원 종류 ${typeOf(it)}`);
    (it.profiles || []).forEach((p) => pids.has(p) || errs.push(`${at}: 모르는 작업 영역 ${p}${mids.has(p) ? ' (모드이므로 modes 에 넣으세요)' : ''}`));
    (it.modes || []).forEach((m) => mids.has(m) || errs.push(`${at}: 모르는 모드 ${m}`));
    (it.flags || []).forEach((f) => badge(f) || errs.push(`${at}: 무닌 기준에 없는 배지 ${f}`));
    (it.needs || []).forEach((n) => meta.needs[n] || errs.push(`${at}: 모르는 준비물 ${n}`));
    const agentList = (where, v) => {
      if (v === undefined) return;
      if (!Array.isArray(v) || !v.length) errs.push(`${at}: ${where} agents 는 비어 있지 않은 배열`);
      else v.forEach((x) => AGENT_IDS.includes(x) || errs.push(`${at}: ${where} 모르는 에이전트 ${x} (아는 것: ${AGENT_IDS.join(', ')})`));
    };
    agentList('', it.agents);
    (it.steps || []).forEach((s, i) => {
      if (!OPS.has(s.op)) errs.push(`${at}: steps[${i}] 모르는 op ${s.op}`);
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
  (rules.riskyFlags || []).forEach((f) => badge(f) || errs.push(`추천 규칙 riskyFlags: 무닌 기준에 없는 배지 ${f}`));
  return errs;
}

function render(data) {
  const { wings, meta } = data;
  const FLAGS = {};
  for (const [f, label] of Object.entries(wings.flags)) if (!TIERS.includes(f)) FLAGS[f] = { label, tip: (meta.flagTips || {})[f] || label };
  const body = {
    PROFILES: data.profiles,
    MODES: data.modes,
    FLAGS,
    NEEDS: meta.needs,
    ITEMS: data.items.map((it) => ({ ...it, type: typeOf(it) })),
    RULES: data.rules,
    // 설치 대상 에이전트의 이름 (무닌 wings engines)
    ENGINES: (wings.engines || []).map((e) => ({ id: e.id, label: e.label, product: e.product, company: e.company })),
    OFFICIAL: meta.official,
    source: meta.source,
    WINGS: {
      standard: wings.standard,
      version: wings.version,
      commit: data.source.commit.slice(0, 7),
      tiers: { core: wings.flags.core, pick: wings.flags.pick },
      recommendRule: wings.recommend_rule || '',
      toolsFrom: data.tools ? 'muninn' : 'local',
    },
  };
  const json = JSON.stringify(body, null, 2);
  const version = crypto.createHash('sha256').update(json).digest('hex').slice(0, 12);
  return `/* 자동 생성 파일입니다. 직접 고치지 마세요.
 * 원본: installer/catalog/*.json + installer/standards/ → node installer/build.js
 * 데이터 버전: ${version}
 */
(function (root) {
  const CATALOG = ${json.replace(/\n/g, '\n  ')};
  CATALOG.VERSION = '${version}';
  if (typeof module === 'object' && module.exports) module.exports = CATALOG;
  else root.CATALOG = CATALOG;
})(typeof globalThis !== 'undefined' ? globalThis : this);
`;
}

function main() {
  const data = load();
  const errs = validate(data);
  if (errs.length) { console.error('카탈로그 데이터 오류:\n  ' + errs.join('\n  ')); process.exit(1); }
  const out = render(data);
  if (process.argv.includes('--check')) {
    const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (cur !== out) { console.error('catalog.js 가 데이터(catalog/, standards/)와 다릅니다. node installer/build.js 를 실행하세요.'); process.exit(1); }
    console.log(`카탈로그 정상 (${data.items.length}개)`);
    return;
  }
  fs.writeFileSync(OUT, out);
  console.log(`catalog.js 생성 (${data.items.length}개 항목)`);
}

if (require.main === module) main();
module.exports = { load, validate, render, typeOf, pickRules, AGENT_IDS, SERVICE_FILE };
