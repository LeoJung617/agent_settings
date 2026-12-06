#!/usr/bin/env node
/*
 * 2nd brain(self-assetizer) ↔ 저장소 카탈로그 동기화 도우미. 원본은 2nd brain 입니다.
 * 2nd brain 은 MCP 커넥터로만 읽고 쓸 수 있어서, 실제 호출은 에이전트(/plugin-picker:sync)가 하고
 * 이 스크립트는 형식 변환과 비교만 맡습니다.
 *
 *   node sync.js export [--only id,id]
 *       저장소 카탈로그 → 2nd brain 에 저장할 항목 목록(JSON). 첫 등록이나 2nd brain 에 없는 항목을 올릴 때 씀
 *   node sync.js apply <brain.json> [--dry-run]
 *       2nd brain 에서 읽은 항목들(get_item 결과 텍스트 배열 또는 {text} 배열)을 저장소 카탈로그에 반영
 *       2nd brain 쪽 내용이 이깁니다. 바뀐 점을 표로 출력하고, 검사에 실패하면 아무것도 쓰지 않습니다.
 *
 * 2nd brain 항목 형식: 본문 안에 ```json setup-catalog``` (도구 1개) 또는
 * ```json setup-catalog-rules``` (작업 영역·추천 규칙·배지 정의) 코드 블록 하나.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { load, validate } = require('./build.js');

const DIR = path.join(__dirname, 'catalog');
const ITEM_TAG = 'setup-catalog';
const RULES_TAG = 'setup-catalog-rules';
const RULES_SLUG = 'setup-catalog-rules';
const slugOf = (id) => `setup-${id}`;

function kindOf(it) {
  const ops = it.steps.map((s) => s.op);
  if (ops.some((o) => o === 'mcp' || o === 'mcphttp')) return 'mcp';
  if (ops.some((o) => ['plugin', 'skills', 'clone'].includes(o))) return 'skill';
  return 'config';
}

function exportEntries(data, only) {
  const out = [];
  for (const it of data.items) {
    if (only && !only.includes(it.id)) continue;
    const { brainStatus, ...plain } = it;
    out.push({
      slug: slugOf(it.id),
      title: `세팅 카탈로그: ${it.name}`,
      kind: kindOf(it),
      domain: 'common',
      summary: it.line,
      tags: [ITEM_TAG, it.id, it.tier, ...it.profiles],
      evidence: data.meta.source,
      evidence_strength: 'claimed',
      project: 'agent_settings',
      body: `${it.what}\n\n쓰는 법: ${it.use}\n\n저장소: ${it.repo}\n\n아래 블록은 세팅 도구가 읽는 데이터입니다. 고치면 다음 동기화 때 저장소에 반영됩니다.\n\n\`\`\`json ${ITEM_TAG}\n${JSON.stringify(plain, null, 2)}\n\`\`\`\n`,
    });
  }
  if (!only) {
    const payload = { profiles: data.profiles, rules: data.rules, meta: data.meta };
    out.push({
      slug: RULES_SLUG,
      title: '세팅 카탈로그: 작업 영역·추천 규칙',
      kind: 'config',
      domain: 'common',
      summary: '플러그인 세팅 도구의 작업 영역, 프로젝트 분석 규칙, 키워드, 겹치는 조합, 배지 정의',
      tags: [RULES_TAG],
      evidence: data.meta.source,
      evidence_strength: 'claimed',
      project: 'agent_settings',
      body: `플러그인 세팅 도구(plugin-picker)가 추천에 쓰는 기준입니다. 고치면 다음 동기화 때 저장소에 반영됩니다.\n\n\`\`\`json ${RULES_TAG}\n${JSON.stringify(payload, null, 2)}\n\`\`\`\n`,
    });
  }
  return out;
}

// get_item 결과 텍스트 하나를 해석합니다.
function parseBrainText(text) {
  const head = text.match(/^##\s*\[([^/\]]+)\/([^\]]+)\]\s*(.*?)\s*(\((candidate|proven)\))?\s*`([^`]+)`\s*$/m);
  const status = head && head[5] === 'candidate' ? 'candidate' : 'proven';
  const slug = head ? head[6] : null;
  const block = (tag) => {
    const m = text.match(new RegExp('```json ' + tag + '\\s*\\n([\\s\\S]*?)\\n```'));
    return m ? JSON.parse(m[1]) : null;
  };
  const rules = block(RULES_TAG);
  if (rules) return { type: 'rules', slug, status, data: rules };
  const item = block(ITEM_TAG);
  if (item) return { type: 'item', slug, status, data: item };
  return { type: 'other', slug, status };
}

function diffItems(before, after) {
  const b = new Map(before.map((it) => [it.id, it]));
  const a = new Map(after.map((it) => [it.id, it]));
  const rows = [];
  for (const [id, it] of a) {
    if (!b.has(id)) { rows.push({ change: '추가', id, name: it.name }); continue; }
    const old = b.get(id);
    const keys = [...new Set([...Object.keys(old), ...Object.keys(it)])].filter((k) => JSON.stringify(old[k]) !== JSON.stringify(it[k]));
    if (keys.includes('brainStatus') && it.brainStatus === 'proven') rows.push({ change: '검증됨으로 승격', id, name: it.name });
    const rest = keys.filter((k) => k !== 'brainStatus');
    if (rest.length) rows.push({ change: '수정', id, name: it.name, fields: rest });
  }
  for (const [id, it] of b) if (!a.has(id)) rows.push({ change: '삭제', id, name: it.name });
  return rows;
}

function apply(entries, { dryRun } = {}) {
  const cur = load();
  const parsed = entries.map((e) => parseBrainText(typeof e === 'string' ? e : e.text));
  const items = parsed.filter((p) => p.type === 'item');
  const rules = parsed.find((p) => p.type === 'rules');
  if (!items.length) throw new Error('2nd brain 에서 setup-catalog 항목을 하나도 찾지 못했습니다. 첫 등록(export)이 필요합니다.');
  const next = {
    items: items.map((p) => ({ ...p.data, brainStatus: p.status })).sort((x, y) => x.no - y.no),
    profiles: rules ? rules.data.profiles : cur.profiles,
    rules: rules ? rules.data.rules : cur.rules,
    meta: rules ? rules.data.meta : cur.meta,
  };
  const errs = validate(next);
  const rows = diffItems(cur.items, next.items);
  const rulesChanged = JSON.stringify([cur.profiles, cur.rules, cur.meta]) !== JSON.stringify([next.profiles, next.rules, next.meta]);
  if (errs.length) return { ok: false, errs, rows, rulesChanged };
  if (!dryRun) {
    const w = (f, v) => fs.writeFileSync(path.join(DIR, f), JSON.stringify(v, null, 2) + '\n');
    w('items.json', next.items); w('profiles.json', next.profiles); w('rules.json', next.rules); w('meta.json', next.meta);
  }
  return { ok: true, errs: [], rows, rulesChanged, missingRules: !rules };
}

function main() {
  const [cmd, file] = process.argv.slice(2).filter((x) => !x.startsWith('--'));
  const flag = (k) => process.argv.indexOf(k);
  if (cmd === 'export') {
    const i = flag('--only');
    const only = i > 0 ? process.argv[i + 1].split(',') : null;
    return console.log(JSON.stringify(exportEntries(load(), only), null, 2));
  }
  if (cmd === 'apply' && file) {
    const r = apply(JSON.parse(fs.readFileSync(file, 'utf8')), { dryRun: flag('--dry-run') > 0 });
    if (!r.ok) { console.error('2nd brain 데이터에 오류가 있어 반영하지 않았습니다:\n  ' + r.errs.join('\n  ')); process.exit(1); }
    if (!r.rows.length && !r.rulesChanged) return console.log('바뀐 점 없음');
    console.log('| 변경 | 항목 | 바뀐 필드 |\n| --- | --- | --- |');
    r.rows.forEach((x) => console.log(`| ${x.change} | ${x.name} (${x.id}) | ${(x.fields || []).join(', ')} |`));
    if (r.rulesChanged) console.log('| 수정 | 작업 영역·추천 규칙 | rules |');
    if (r.missingRules) console.log('\n주의: 2nd brain 에 setup-catalog-rules 항목이 없어 규칙은 저장소 것을 유지했습니다.');
    if (flag('--dry-run') < 0) console.log('\n반영했습니다. node installer/build.js 를 실행하세요.');
    return;
  }
  console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(2, 16).map((l) => l.replace(/^ \*\s?/, '')).join('\n'));
}

if (require.main === module) main();
module.exports = { exportEntries, parseBrainText, apply, diffItems, slugOf };
