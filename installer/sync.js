#!/usr/bin/env node
/*
 * 무닌 → 이 저장소 동기화. 기준(wings.yaml)과 도구 목록(tools.json)은 모두 무닌이 정하고,
 * 이 저장소는 사본을 가져와 검사한 뒤 반영만 합니다. 여기서 목록이나 기준을 고치지 않습니다.
 *
 *   node sync.js pull <muninn 저장소 폴더> [--commit <sha>] [--dry-run] [--json]
 *       <폴더>/standards/wings/wings.yaml, tools.json, standards/services/agent_settings.yaml(wings v4 부터)을
 *       가져와 검사하고 installer/standards/ 사본을 바꿉니다.
 *       검사에 실패하면 아무것도 쓰지 않고 종료 코드 1. 바뀐 점이 없으면 "바뀐 점 없음".
 *   node sync.js export-tools
 *       지금 쓰는 도구 목록을 무닌 tools.json 형식으로 출력합니다 (무닌으로 옮길 때 한 번 씀).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { load, validate, pickRules, SERVICE_FILE } = require('./build.js');
const yaml = require('./yaml-lite.js');

const ROOT = __dirname;
const STD = path.join(ROOT, 'standards');
const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);

function exportTools(data) {
  return {
    standard: 'muninn.wings.tools',
    version: 2,
    summary: '에이전트 세팅 도구(agent_settings)가 설치하는 자원 목록. 분류·배지·작업 영역은 wings.yaml 을 따른다. v2: 항목·단계의 agents(claude, codex, gemini, grok)와 plugin 단계의 gext(Gemini 확장 저장소).',
    source: data.meta.source,
    official: data.meta.official,
    flagTips: data.meta.flagTips || {},
    needs: data.meta.needs || {},
    items: data.items.map(({ brainStatus, ...it }) => it),
  };
}

function diffItems(before, after) {
  const b = new Map(before.map((it) => [it.id, it]));
  const a = new Map(after.map((it) => [it.id, it]));
  const rows = [];
  for (const [id, it] of a) {
    if (!b.has(id)) { rows.push({ change: '추가', id, name: it.name, fields: [] }); continue; }
    const old = b.get(id);
    const fields = [...new Set([...Object.keys(old), ...Object.keys(it)])].filter((k) => !same(old[k], it[k]));
    if (fields.length) rows.push({ change: '수정', id, name: it.name, fields });
  }
  for (const [id, it] of b) if (!a.has(id)) rows.push({ change: '삭제', id, name: it.name, fields: [] });
  return rows;
}

function gitHead(dir) {
  try { return execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch (e) { return null; }
}

function pull(muninnDir, { commit, dryRun } = {}) {
  const src = path.join(muninnDir, 'standards', 'wings');
  const wingsPath = path.join(src, 'wings.yaml');
  const toolsPath = path.join(src, 'tools.json');
  const servicePath = path.join(muninnDir, 'standards', 'services', 'agent_settings.yaml');
  if (!fs.existsSync(wingsPath)) return { ok: false, errs: [`${wingsPath} 가 없습니다`] };
  const cur = load();
  const wingsText = fs.readFileSync(wingsPath, 'utf8');
  let wings, tools = null;
  try { wings = yaml.parse(wingsText); } catch (e) { return { ok: false, errs: [`wings.yaml 해석 실패: ${e.message}`] }; }
  let serviceText = null, service = null;
  if (fs.existsSync(servicePath)) {
    serviceText = fs.readFileSync(servicePath, 'utf8');
    try { service = yaml.parse(serviceText); } catch (e) { return { ok: false, errs: [`services/agent_settings.yaml 해석 실패: ${e.message}`] }; }
  }
  if (fs.existsSync(toolsPath)) {
    try { tools = JSON.parse(fs.readFileSync(toolsPath, 'utf8')); } catch (e) { return { ok: false, errs: [`tools.json 해석 실패: ${e.message}`] }; }
  } else if (cur.tools) {
    return { ok: false, errs: ['무닌에 standards/wings/tools.json 이 없어졌습니다. 실수일 수 있어 반영하지 않았습니다.'] };
  }
  const next = {
    ...cur,
    wings,
    service,
    ...pickRules(wings, service),
    tools,
    items: tools ? tools.items : cur.items,
    meta: tools ? { source: tools.source, official: tools.official, flagTips: tools.flagTips || {}, needs: tools.needs || {} } : cur.meta,
  };
  const errs = validate(next);
  const sha = commit || gitHead(muninnDir) || 'unknown';
  const wingsChanged = Object.keys({ ...cur.wings, ...wings }).filter((k) => !same(cur.wings[k], wings[k]));
  const curService = cur.service || {};
  const serviceChanged = Object.keys({ ...curService, ...(service || {}) }).filter((k) => !same(curService[k], (service || {})[k]));
  const rows = Array.isArray(next.items) ? diffItems(cur.items.map(({ brainStatus, ...it }) => it), next.items) : [];
  const toolsAdopted = !!tools && !cur.tools;
  const metaChanged = !same(cur.meta, next.meta);
  const changed = wingsChanged.length > 0 || serviceChanged.length > 0 || rows.length > 0 || toolsAdopted || metaChanged;
  if (errs.length) return { ok: false, errs, wingsChanged, serviceChanged, rows, sha };
  if (changed && !dryRun) {
    fs.writeFileSync(path.join(STD, 'wings.yaml'), wingsText);
    const svcCopy = path.join(STD, SERVICE_FILE);
    if (serviceText !== null) fs.writeFileSync(svcCopy, serviceText);
    else if (fs.existsSync(svcCopy)) fs.unlinkSync(svcCopy);
    if (tools) fs.writeFileSync(path.join(STD, 'tools.json'), JSON.stringify(tools, null, 2) + '\n');
    const s = JSON.parse(fs.readFileSync(path.join(STD, 'SOURCE.json'), 'utf8'));
    fs.writeFileSync(path.join(STD, 'SOURCE.json'), JSON.stringify({ ...s, path: 'standards/wings/', ...(serviceText !== null ? { service: 'standards/services/agent_settings.yaml' } : {}), commit: sha }, null, 2) + '\n');
    if (toolsAdopted) for (const f of ['items.json', 'meta.json']) { const p = path.join(ROOT, 'catalog', f); if (fs.existsSync(p)) fs.unlinkSync(p); }
  }
  return { ok: true, errs: [], changed, wingsChanged, serviceChanged, rows, toolsAdopted, metaChanged, sha, version: wings.version, serviceVersion: service ? service.version : null };
}

function report(r) {
  if (!r.ok) return '무닌 데이터를 반영하지 않았습니다 (검사 실패):\n  ' + r.errs.join('\n  ');
  if (!r.changed) return `바뀐 점 없음 (무닌 ${r.sha.slice(0, 7)})`;
  const out = [`무닌 ${r.sha.slice(0, 7)} 반영 (wings v${r.version}${r.serviceVersion ? `, agent_settings 서비스 기준 v${r.serviceVersion}` : ''})`];
  if (r.toolsAdopted) out.push('- 도구 목록을 무닌 tools.json 으로 전환 (catalog/items.json, meta.json 삭제)');
  if (r.wingsChanged.length) out.push(`- 기준(wings) 바뀐 부분: ${r.wingsChanged.join(', ')}`);
  if (r.serviceChanged.length) out.push(`- 서비스 기준(services/agent_settings.yaml) 바뀐 부분: ${r.serviceChanged.join(', ')}`);
  if (r.metaChanged && !r.toolsAdopted) out.push('- 배지 설명·준비물 정의 변경');
  if (r.rows.length) {
    out.push('', '| 변경 | 도구 | 바뀐 필드 |', '| --- | --- | --- |');
    r.rows.forEach((x) => out.push(`| ${x.change} | ${x.name} (${x.id}) | ${x.fields.join(', ')} |`));
  }
  return out.join('\n');
}

function main() {
  const args = process.argv.slice(2);
  const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
  const cmd = args[0];
  if (cmd === 'export-tools') return console.log(JSON.stringify(exportTools(load()), null, 2));
  if (cmd === 'pull' && args[1]) {
    const r = pull(path.resolve(args[1]), { commit: opt('--commit'), dryRun: args.includes('--dry-run') });
    console.log(args.includes('--json') ? JSON.stringify(r, null, 2) : report(r));
    if (!r.ok) process.exit(1);
    return;
  }
  const src = fs.readFileSync(__filename, 'utf8').split('\n');
  console.log(src.slice(2, src.indexOf(' */')).map((l) => l.replace(/^ \*\s?/, '')).join('\n'));
}

if (require.main === module) main();
module.exports = { pull, exportTools, diffItems, report };
