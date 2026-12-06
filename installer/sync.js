#!/usr/bin/env node
/*
 * 세팅 기준의 원본은 이 저장소(installer/catalog/*.json)입니다. 2nd brain(self-assetizer)은
 * 제안과 경험이 쌓이는 곳이고, 그중 검증된(proven) 것만 PR 로 저장소에 들어옵니다. 최종 결정은 git(PR 리뷰)에서 합니다.
 * 2nd brain 은 MCP 커넥터로만 읽고 쓸 수 있어서, 실제 호출은 에이전트(/plugin-picker:sync)가 하고
 * 이 스크립트는 형식 변환과 비교만 맡습니다.
 *
 *   node sync.js export [--only id,id]
 *       저장소 카탈로그 → 2nd brain 에 올릴 항목 목록(JSON). 머지된 기준을 2nd brain 에 참고본으로 올릴 때 씀
 *   node sync.js propose <brain.json> [--write] [--include-candidates]
 *       2nd brain 에서 읽은 항목들(get_item 결과 텍스트 배열 또는 {text} 배열)과 저장소를 비교해 제안 표를 출력
 *       proven 항목의 추가·수정만 제안합니다. candidate 는 참고로만 보여 주고, 2nd brain 에 없다고 지우지 않습니다.
 *       --write 를 주면 제안을 저장소 파일에 씁니다(검사에 실패하면 아무것도 쓰지 않음). 그 뒤 PR 로 리뷰합니다.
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
      body: `${it.what}\n\n쓰는 법: ${it.use}\n\n저장소: ${it.repo}\n\n아래 블록은 저장소(원본)에 있는 현재 기준입니다. 바꾸자는 제안은 이 블록을 고쳐 남기세요. 검증됨(proven)이 되면 저장소에 PR 로 제안되고, 결정은 PR 리뷰에서 합니다.\n\n\`\`\`json ${ITEM_TAG}\n${JSON.stringify(plain, null, 2)}\n\`\`\`\n`,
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
      body: `플러그인 세팅 도구(plugin-picker)가 추천에 쓰는 기준입니다. 원본은 저장소에 있고 이 항목은 참고본입니다. 바꾸자는 제안은 이 블록을 고쳐 남기세요. 검증됨(proven)이 되면 저장소에 PR 로 제안됩니다.\n\n\`\`\`json ${RULES_TAG}\n${JSON.stringify(payload, null, 2)}\n\`\`\`\n`,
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

const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
const strip = ({ brainStatus, ...rest }) => rest;

// 2nd brain 항목과 저장소를 비교해 제안을 만듭니다. 저장소에만 있는 것은 건드리지 않습니다.
function propose(entries, { write, includeCandidates } = {}) {
  const cur = load();
  const parsed = entries.map((e) => parseBrainText(typeof e === 'string' ? e : e.text));
  const take = (p) => p.status === 'proven' || includeCandidates;
  const byId = new Map(cur.items.map((it) => [it.id, it]));
  const rows = [];
  const pending = [];
  const nextItems = cur.items.map((it) => ({ ...it }));
  for (const p of parsed.filter((x) => x.type === 'item')) {
    const it = p.data;
    const old = byId.get(it.id);
    const fields = old ? [...new Set([...Object.keys(strip(old)), ...Object.keys(it)])].filter((k) => k !== 'brainStatus' && !same(old[k], it[k])) : null;
    const change = !old ? '추가' : fields.length ? '수정' : null;
    if (!take(p)) { if (change) pending.push({ change, id: it.id, name: it.name, fields: fields || [] }); continue; }
    if (change) {
      rows.push({ change, id: it.id, name: it.name, fields: fields || [] });
      const v = { ...it, brainStatus: 'proven' };
      if (old) nextItems[nextItems.findIndex((x) => x.id === it.id)] = v; else nextItems.push(v);
    } else if (p.status === 'proven' && old.brainStatus !== 'proven') {
      rows.push({ change: '검증됨 표시', id: it.id, name: it.name, fields: [] });
      nextItems.find((x) => x.id === it.id).brainStatus = 'proven';
    }
  }
  nextItems.sort((x, y) => x.no - y.no);
  const next = { items: nextItems, profiles: cur.profiles, rules: cur.rules, meta: cur.meta };
  const r = parsed.find((x) => x.type === 'rules');
  let rulesChanged = false;
  let rulesPending = false;
  if (r && !same([cur.profiles, cur.rules, cur.meta], [r.data.profiles, r.data.rules, r.data.meta])) {
    if (take(r)) { rulesChanged = true; Object.assign(next, { profiles: r.data.profiles, rules: r.data.rules, meta: r.data.meta }); } else rulesPending = true;
  }
  const errs = validate(next);
  if (errs.length) return { ok: false, errs, rows, pending, rulesChanged, rulesPending };
  if (write && (rows.length || rulesChanged)) {
    const w = (f, v) => fs.writeFileSync(path.join(DIR, f), JSON.stringify(v, null, 2) + '\n');
    w('items.json', next.items); w('profiles.json', next.profiles); w('rules.json', next.rules); w('meta.json', next.meta);
  }
  return { ok: true, errs: [], rows, pending, rulesChanged, rulesPending };
}

function main() {
  const [cmd, file] = process.argv.slice(2).filter((x) => !x.startsWith('--'));
  const flag = (k) => process.argv.indexOf(k);
  if (cmd === 'export') {
    const i = flag('--only');
    const only = i > 0 ? process.argv[i + 1].split(',') : null;
    return console.log(JSON.stringify(exportEntries(load(), only), null, 2));
  }
  if (cmd === 'propose' && file) {
    const write = flag('--write') > 0;
    const r = propose(JSON.parse(fs.readFileSync(file, 'utf8')), { write, includeCandidates: flag('--include-candidates') > 0 });
    if (!r.ok) { console.error('제안을 적용하면 카탈로그 검사에 실패합니다. 쓰지 않았습니다:\n  ' + r.errs.join('\n  ')); process.exit(1); }
    if (!r.rows.length && !r.rulesChanged) console.log('저장소에 제안할 검증된 변경 없음');
    else {
      console.log('| 제안 | 항목 | 바뀐 필드 |\n| --- | --- | --- |');
      r.rows.forEach((x) => console.log(`| ${x.change} | ${x.name} (${x.id}) | ${x.fields.join(', ')} |`));
      if (r.rulesChanged) console.log('| 수정 | 작업 영역·추천 규칙 | rules |');
    }
    if (r.pending.length || r.rulesPending) {
      console.log('\n아직 후보(candidate)라 제안하지 않은 것:');
      r.pending.forEach((x) => console.log(`- ${x.change}: ${x.name} (${x.id}) ${x.fields.join(', ')}`));
      if (r.rulesPending) console.log('- 수정: 작업 영역·추천 규칙');
    }
    if (write && (r.rows.length || r.rulesChanged)) console.log('\n저장소 파일에 썼습니다. node installer/build.js 를 실행하고 PR 로 리뷰하세요.');
    return;
  }
  console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(2, 17).map((l) => l.replace(/^ \*\s?/, '')).join('\n'));
}

if (require.main === module) main();
module.exports = { exportEntries, parseBrainText, propose, slugOf };
