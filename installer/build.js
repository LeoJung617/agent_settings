#!/usr/bin/env node
/*
 * catalog/*.json (원본 데이터) → catalog.js (웹 화면·CLI가 읽는 파일)
 *
 *   node installer/build.js          검사 후 catalog.js 생성
 *   node installer/build.js --check  검사만, catalog.js 가 데이터와 다르면 실패
 *
 * 항목·기준을 바꿀 때는 catalog/ 아래 JSON만 고치고 이 스크립트를 돌리세요.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DIR = path.join(__dirname, 'catalog');
const OUT = path.join(__dirname, 'catalog.js');
const read = (f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));

function load() {
  const items = read('items.json');
  const profiles = read('profiles.json');
  const meta = read('meta.json');
  const rules = read('rules.json');
  return { items, profiles, meta, rules };
}

const OPS = new Set(['plugin', 'mcp', 'mcphttp', 'skills', 'clone', 'run']);

// 데이터가 서로 맞는지 검사합니다. 문제 목록을 돌려줍니다.
function validate({ items, profiles, meta, rules }) {
  const errs = [];
  const ids = new Set();
  const pids = new Set(profiles.map((p) => p.id));
  const nos = new Set();
  for (const it of items) {
    const at = `items.json ${it.id || '(id 없음)'}`;
    if (!/^[a-z0-9][a-z0-9-]*$/.test(it.id || '')) errs.push(`${at}: id 는 소문자·숫자·하이픈만`);
    if (ids.has(it.id)) errs.push(`${at}: id 중복`);
    ids.add(it.id);
    if (nos.has(it.no)) errs.push(`${at}: 번호 ${it.no} 중복`);
    nos.add(it.no);
    for (const k of ['name', 'cat', 'line', 'what', 'use', 'repo']) if (!it[k]) errs.push(`${at}: ${k} 없음`);
    if (!['core', 'pick'].includes(it.tier)) errs.push(`${at}: tier 는 core 또는 pick`);
    (it.profiles || []).forEach((p) => pids.has(p) || errs.push(`${at}: 모르는 작업 영역 ${p}`));
    (it.flags || []).forEach((f) => meta.flags[f] || errs.push(`${at}: 모르는 배지 ${f}`));
    (it.needs || []).forEach((n) => meta.needs[n] || errs.push(`${at}: 모르는 준비물 ${n}`));
    (it.steps || []).forEach((s, i) => {
      if (!OPS.has(s.op)) errs.push(`${at}: steps[${i}] 모르는 op ${s.op}`);
      if (s.op === 'plugin' && !(s.name && s.src && s.id)) errs.push(`${at}: plugin 단계에는 name, src, id 가 필요`);
      if (s.op === 'run' && !(s.label && s.sh && (s.ps || s.ps === null))) errs.push(`${at}: run 단계에는 label, sh, ps(없으면 null) 가 필요`);
    });
    if (!Array.isArray(it.steps)) errs.push(`${at}: steps 배열 없음`);
  }
  const ref = (where, id) => ids.has(id) || errs.push(`rules.json ${where}: 없는 항목 ${id}`);
  (rules.overlaps || []).forEach((o, i) => o.items.forEach((id) => ref(`overlaps[${i}]`, id)));
  (rules.signals || []).forEach((s, i) => {
    s.items.forEach((id) => ref(`signals[${i}] "${s.why}"`, id));
    (s.profiles || []).forEach((p) => pids.has(p) || errs.push(`rules.json signals[${i}]: 모르는 작업 영역 ${p}`));
  });
  (rules.keywords || []).forEach((k, i) => {
    k.items.forEach((id) => ref(`keywords[${i}]`, id));
    if (!pids.has(k.profile)) errs.push(`rules.json keywords[${i}]: 모르는 작업 영역 ${k.profile}`);
    try { new RegExp(k.pattern, 'i'); } catch (e) { errs.push(`rules.json keywords[${i}]: 잘못된 정규식`); }
  });
  (rules.riskyFlags || []).forEach((f) => meta.flags[f] || errs.push(`rules.json riskyFlags: 모르는 배지 ${f}`));
  return errs;
}

function render(data) {
  const body = {
    PROFILES: data.profiles,
    FLAGS: data.meta.flags,
    NEEDS: data.meta.needs,
    ITEMS: data.items,
    RULES: data.rules,
    OFFICIAL: data.meta.official,
    source: data.meta.source,
  };
  const json = JSON.stringify(body, null, 2);
  const version = crypto.createHash('sha256').update(json).digest('hex').slice(0, 12);
  return `/* 자동 생성 파일입니다. 직접 고치지 마세요.
 * 원본: installer/catalog/*.json → node installer/build.js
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
    if (cur !== out) { console.error('catalog.js 가 catalog/*.json 과 다릅니다. node installer/build.js 를 실행하세요.'); process.exit(1); }
    console.log(`카탈로그 정상 (${data.items.length}개)`);
    return;
  }
  fs.writeFileSync(OUT, out);
  console.log(`catalog.js 생성 (${data.items.length}개 항목)`);
}

if (require.main === module) main();
module.exports = { load, validate, render };
