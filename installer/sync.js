#!/usr/bin/env node
/*
 * 무닌(2nd brain) ↔ 이 저장소 동기화 도우미.
 * - 기준(자원 종류·배지·추천 규칙)은 무닌이 정합니다. standards/wings.yaml 은 그 사본입니다.
 * - 도구 목록의 원본은 이 저장소(catalog/items.json)입니다. 무닌에서 자산(asset)이 된 제안만 PR 로 들어옵니다.
 * 무닌은 MCP 로만 읽고 쓸 수 있어서, 실제 호출은 에이전트(/plugin-picker:sync)가 하고 이 스크립트는 변환과 비교만 맡습니다.
 *
 *   node sync.js wings <wings.yaml> <commit>
 *       무닌 저장소에서 받은 wings.yaml 을 검사하고, 도구 목록이 새 기준을 지키면 standards/ 사본을 바꿉니다
 *   node sync.js export [--only id,id]
 *       도구 목록 → 무닌 record 도구에 넣을 resource 기록 목록(JSON). body.ref 가 이 저장소 원본을 가리킵니다
 *   node sync.js propose <records.json> [--write] [--include-candidates]
 *       무닌 get 결과 텍스트 배열(또는 {text} 배열)과 도구 목록을 비교해 제안 표를 출력
 *       자산(asset)인 기록의 추가·수정만 제안합니다. 후보는 참고로만 보여 주고, 무닌에 없다고 지우지 않습니다.
 *       --write 를 주면 제안을 catalog/items.json 에 씁니다(검사에 실패하면 쓰지 않음). 그 뒤 PR 로 리뷰합니다.
 *
 * 무닌 기록 형식: kind=resource, body 의 how_to 안에 ```json setup-catalog``` 코드 블록 하나 (도구 1개의 데이터).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { load, validate, typeOf } = require('./build.js');
const yaml = require('./yaml-lite.js');

const DIR = path.join(__dirname, 'catalog');
const STD = path.join(__dirname, 'standards');
const TAG = 'setup-catalog';
const REPO = 'LeoJung617/agent_settings';
const refOf = (id) => `https://github.com/${REPO}/blob/main/installer/catalog/items.json#id=${id}`;

function exportRecords(data, only) {
  const pname = new Map(data.profiles.map((p) => [p.id, p.name]));
  return data.items.filter((it) => !only || only.includes(it.id)).map((it) => {
    const { brainStatus, ...plain } = it;
    const mname = new Map((data.modes || []).map((m) => [m.id, `${m.name} 모드`]));
    const fit = [...it.profiles.map((p) => pname.get(p) || p), ...(it.modes || []).map((m) => mname.get(m) || m)].join(', ');
    return {
      kind: 'resource',
      title: it.name,
      summary: `${it.line}. ${it.tier === 'core' ? '공통 기본 장비' : '골라 쓰는 장비'}${fit ? ` (${fit})` : ''}.`,
      area: 'making',
      visibility: 'private',
      project: 'agent_settings',
      about: [`tool:${it.id}`, 'project:agent_settings'],
      body: {
        type: typeOf(it),
        name: it.id,
        ref: refOf(it.id),
        flags: [it.tier, ...it.flags],
        good_for: fit || it.line,
        how_to: `${it.what}\n\n쓰는 법: ${it.use}\n\n저장소: ${it.repo}\n\n원본은 ${refOf(it.id)} 입니다. 바꾸자는 제안은 아래 블록을 고친 기록으로 남기세요. 자산이 되면 저장소에 PR 로 제안되고, 결정은 PR 리뷰에서 합니다.\n\n\`\`\`json ${TAG}\n${JSON.stringify(plain, null, 2)}\n\`\`\``,
      },
      evidence: [{ type: 'doc', ref: refOf(it.id), note: data.meta.source }],
      links: [{ to: refOf(it.id), rel: 'derived_from', basis: 'stated' }], // wings v2 sync_rule.link
    };
  });
}

// 무닌 get 결과(또는 예전 self-assetizer get_item 결과) 텍스트 하나를 해석합니다.
function parseRecordText(text) {
  let status = 'asset';
  let slug = null;
  const mn = text.match(/^##\s*\[([a-z_]+)(?:\s*·\s*([a-z]+))?\]\s*.*?`([^`]+)`\s*$/m);
  const old = text.match(/^##\s*\[[^/\]]+\/[^\]]+\]\s*.*?(\((candidate|proven)\))?\s*`([^`]+)`\s*$/m);
  if (mn) { status = mn[2] || 'asset'; slug = mn[3]; } else if (old) { status = old[2] === 'candidate' ? 'candidate' : 'asset'; slug = old[3]; }
  const m = text.match(new RegExp('```json ' + TAG + '\\s*\\n([\\s\\S]*?)\\n```'));
  if (!m) return { type: 'other', slug, status };
  return { type: 'item', slug, status, data: JSON.parse(m[1]) };
}

const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);

// 무닌 기록과 도구 목록을 비교해 제안을 만듭니다. 저장소에만 있는 것은 건드리지 않습니다.
function propose(entries, { write, includeCandidates } = {}) {
  const cur = load();
  const parsed = entries.map((e) => parseRecordText(typeof e === 'string' ? e : e.text)).filter((p) => p.type === 'item');
  const byId = new Map(cur.items.map((it) => [it.id, it]));
  const rows = [];
  const pending = [];
  const next = cur.items.map((it) => ({ ...it }));
  for (const p of parsed) {
    if (p.status !== 'asset' && p.status !== 'candidate') continue; // demoted, retired
    const it = p.data;
    const old = byId.get(it.id);
    const fields = old ? [...new Set([...Object.keys(old), ...Object.keys(it)])].filter((k) => k !== 'brainStatus' && !same(old[k], it[k])) : [];
    const change = !old ? '추가' : fields.length ? '수정' : null;
    if (p.status === 'candidate' && !includeCandidates) { if (change) pending.push({ change, id: it.id, name: it.name, fields, slug: p.slug }); continue; }
    if (change) {
      rows.push({ change, id: it.id, name: it.name, fields, slug: p.slug });
      const v = { ...it, ...(p.status === 'asset' ? { brainStatus: 'proven' } : {}) };
      if (old) next[next.findIndex((x) => x.id === it.id)] = v; else next.push(v);
    } else if (p.status === 'asset' && old.brainStatus !== 'proven') {
      rows.push({ change: '검증됨 표시', id: it.id, name: it.name, fields: [], slug: p.slug });
      next.find((x) => x.id === it.id).brainStatus = 'proven';
    }
  }
  next.sort((x, y) => x.no - y.no);
  const errs = validate({ ...cur, items: next });
  if (errs.length) return { ok: false, errs, rows, pending };
  if (write && rows.length) fs.writeFileSync(path.join(DIR, 'items.json'), JSON.stringify(next, null, 2) + '\n');
  return { ok: true, errs: [], rows, pending };
}

// 새 wings.yaml 을 받아 검사하고, 통과하면 사본을 바꿉니다.
function updateWings(text, commit, { write } = {}) {
  const wings = yaml.parse(text);
  const cur = load();
  const errs = validate({ ...cur, wings });
  const before = cur.wings;
  const changed = Object.keys({ ...before, ...wings }).filter((k) => !same(before[k], wings[k]));
  if (!errs.length && write) {
    fs.writeFileSync(path.join(STD, 'wings.yaml'), text);
    const src = JSON.parse(fs.readFileSync(path.join(STD, 'SOURCE.json'), 'utf8'));
    fs.writeFileSync(path.join(STD, 'SOURCE.json'), JSON.stringify({ ...src, commit }, null, 2) + '\n');
  }
  return { ok: !errs.length, errs, changed, version: wings.version };
}

function main() {
  const args = process.argv.slice(2);
  const pos = args.filter((x, i) => !x.startsWith('--') && args[i - 1] !== '--only');
  const [cmd, file, commit] = pos;
  const flag = (k) => args.includes(k);
  if (cmd === 'export') {
    const i = args.indexOf('--only');
    return console.log(JSON.stringify(exportRecords(load(), i >= 0 ? args[i + 1].split(',') : null), null, 2));
  }
  if (cmd === 'wings' && file && commit) {
    const r = updateWings(fs.readFileSync(file, 'utf8'), commit, { write: true });
    if (!r.ok) { console.error('도구 목록이 새 무닌 기준을 지키지 않아 바꾸지 않았습니다. 목록을 먼저 고치세요:\n  ' + r.errs.join('\n  ')); process.exit(1); }
    console.log(r.changed.length ? `무닌 기준(wings v${r.version})을 바꿨습니다. 바뀐 부분: ${r.changed.join(', ')}\nnode installer/build.js 를 실행하세요.` : '무닌 기준 바뀐 점 없음');
    return;
  }
  if (cmd === 'propose' && file) {
    const write = flag('--write');
    const r = propose(JSON.parse(fs.readFileSync(file, 'utf8')), { write, includeCandidates: flag('--include-candidates') });
    if (!r.ok) { console.error('제안을 적용하면 검사에 실패합니다. 쓰지 않았습니다:\n  ' + r.errs.join('\n  ')); process.exit(1); }
    if (!r.rows.length) console.log('저장소에 제안할 무닌 자산 변경 없음');
    else {
      console.log('| 제안 | 항목 | 바뀐 필드 | 무닌 기록 |\n| --- | --- | --- | --- |');
      r.rows.forEach((x) => console.log(`| ${x.change} | ${x.name} (${x.id}) | ${x.fields.join(', ')} | ${x.slug || ''} |`));
    }
    if (r.pending.length) {
      console.log('\n아직 후보라 제안하지 않은 것:');
      r.pending.forEach((x) => console.log(`- ${x.change}: ${x.name} (${x.id}) ${x.fields.join(', ')} ${x.slug || ''}`));
    }
    if (write && r.rows.length) console.log('\ncatalog/items.json 에 썼습니다. node installer/build.js 를 실행하고 PR 로 리뷰하세요.');
    return;
  }
  const src = fs.readFileSync(__filename, 'utf8').split('\n');
  console.log(src.slice(2, src.indexOf(' */')).map((l) => l.replace(/^ \*\s?/, '')).join('\n'));
}

if (require.main === module) main();
module.exports = { exportRecords, parseRecordText, propose, updateWings, refOf };
