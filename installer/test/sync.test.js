// 무닌 → 이 저장소 가져오기 (installer 폴더를 임시로 복사해 그 안에서 실행)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..');
function sandbox() {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'pull-'));
  const inst = path.join(t, 'installer');
  fs.cpSync(SRC, inst, { recursive: true });
  const mn = path.join(t, 'muninn', 'standards', 'wings');
  fs.mkdirSync(mn, { recursive: true });
  fs.copyFileSync(path.join(inst, 'standards', 'wings.yaml'), path.join(mn, 'wings.yaml'));
  const svc = path.join(inst, 'standards', 'agent_settings.yaml');
  if (fs.existsSync(svc)) {
    fs.mkdirSync(path.join(t, 'muninn', 'standards', 'services'), { recursive: true });
    fs.copyFileSync(svc, path.join(t, 'muninn', 'standards', 'services', 'agent_settings.yaml'));
  }
  const fresh = (m) => { Object.keys(require.cache).filter((k) => k.startsWith(inst)).forEach((k) => delete require.cache[k]); return require(path.join(inst, m)); };
  return { t, inst, mn, muninn: path.join(t, 'muninn'), fresh };
}

test('wings 만 있고 바뀐 것 없으면 "바뀐 점 없음"', () => {
  const s = sandbox();
  const r = s.fresh('sync.js').pull(s.muninn, { commit: 'abc1234' });
  assert.ok(r.ok, r.errs.join('\n'));
  assert.strictEqual(r.changed, false);
});

test('무닌 tools.json 으로 전환: 추가·수정·삭제를 찾고, 예전 목록 파일을 지우고, 빌드가 그대로 됨', () => {
  const s = sandbox();
  const tools = s.fresh('sync.js').exportTools(s.fresh('build.js').load());
  tools.items = tools.items.filter((it) => it.id !== 'reanimate');
  tools.items.find((it) => it.id === 'unslop').line = '바뀐 설명';
  tools.items.push({ ...tools.items.find((it) => it.id === 'unslop'), no: 99, id: 'new-tool', name: 'New Tool' });
  fs.writeFileSync(path.join(s.mn, 'tools.json'), JSON.stringify(tools));
  const r = s.fresh('sync.js').pull(s.muninn, { commit: 'abc1234' });
  assert.ok(r.ok, r.errs.join('\n'));
  assert.ok(r.toolsAdopted);
  const by = (c) => r.rows.filter((x) => x.change === c).map((x) => x.id);
  assert.deepStrictEqual([by('추가'), by('수정'), by('삭제')], [['new-tool'], ['unslop'], ['reanimate']]);
  assert.ok(!fs.existsSync(path.join(s.inst, 'catalog', 'items.json')));
  assert.ok(fs.existsSync(path.join(s.inst, 'standards', 'tools.json')));
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(s.inst, 'standards', 'SOURCE.json'))).commit, 'abc1234');
  execFileSync('node', [path.join(s.inst, 'build.js')]);
  const CAT = s.fresh('catalog.js');
  assert.strictEqual(CAT.WINGS.toolsFrom, 'muninn');
  assert.ok(CAT.ITEMS.some((it) => it.id === 'new-tool') && !CAT.ITEMS.some((it) => it.id === 'reanimate'));
  // 다음 가져오기: 무닌에서 tools.json 이 사라지면 반영하지 않음
  fs.unlinkSync(path.join(s.mn, 'tools.json'));
  const r2 = s.fresh('sync.js').pull(s.muninn, { commit: 'def5678' });
  assert.strictEqual(r2.ok, false);
  assert.match(r2.errs[0], /tools\.json 이 없어졌습니다/);
});

test('무닌 데이터가 기준을 어기면 아무것도 쓰지 않음', () => {
  const s = sandbox();
  const tools = s.fresh('sync.js').exportTools(s.fresh('build.js').load());
  tools.items[0].flags = ['made-up'];
  fs.writeFileSync(path.join(s.mn, 'tools.json'), JSON.stringify(tools));
  const before = fs.readFileSync(path.join(s.inst, 'standards', 'SOURCE.json'), 'utf8');
  const r = s.fresh('sync.js').pull(s.muninn, { commit: 'x' });
  assert.strictEqual(r.ok, false);
  assert.ok(r.errs.some((e) => e.includes('made-up')));
  assert.ok(!fs.existsSync(path.join(s.inst, 'standards', 'tools.json')));
  assert.strictEqual(fs.readFileSync(path.join(s.inst, 'standards', 'SOURCE.json'), 'utf8'), before);
});

test('wings 에서 배지를 빼면 그 배지를 쓰는 도구 때문에 반영하지 않음', () => {
  const s = sandbox();
  const w = fs.readFileSync(path.join(s.mn, 'wings.yaml'), 'utf8').replace(/^\s*hooks:.*\n/m, '');
  fs.writeFileSync(path.join(s.mn, 'wings.yaml'), w);
  const r = s.fresh('sync.js').pull(s.muninn, { commit: 'x' });
  assert.strictEqual(r.ok, false);
  assert.ok(r.errs.some((e) => e.includes('hooks')));
});

// wings v4: profiles·modes·recommend 등이 무닌 standards/services/agent_settings.yaml 로 나감.
// 이 저장소 사본이 아직 v3 이면 같은 내용을 v4 모양(두 파일)으로 나눠 무닌 쪽에 둡니다.
const MOVED = ['source_of_truth', 'sync_rule', 'profiles', 'modes', 'recommend'];
function splitTopLevel(text) {
  const head = [], blocks = [];
  let cur = null, pending = [];
  for (const line of text.split('\n')) {
    const m = /^([a-z_]+):/.exec(line);
    if (m) { cur = { key: m[1], lines: [...pending, line] }; pending = []; blocks.push(cur); }
    else if (/^(#|\s*$)/.test(line)) pending.push(line);
    else (cur ? cur.lines : head).push(...pending.splice(0), line);
  }
  if (cur) cur.lines.push(...pending);
  return blocks;
}
function toV4(s) {
  const svcDir = path.join(s.muninn, 'standards', 'services');
  const svcPath = path.join(svcDir, 'agent_settings.yaml');
  if (fs.existsSync(svcPath)) return;
  const blocks = splitTopLevel(fs.readFileSync(path.join(s.mn, 'wings.yaml'), 'utf8'));
  const wings = blocks.filter((b) => !MOVED.includes(b.key)).map((b) => (b.key === 'version' ? ['version: 4'] : b.lines).join('\n')).join('\n');
  const service = ['standard: muninn.services.agent_settings', 'version: 1', 'summary: 시험용']
    .concat(blocks.filter((b) => MOVED.includes(b.key)).map((b) => b.lines.join('\n'))).join('\n') + '\n';
  fs.writeFileSync(path.join(s.mn, 'wings.yaml'), wings);
  fs.mkdirSync(svcDir, { recursive: true });
  fs.writeFileSync(svcPath, service);
}

test('wings v4: 서비스 기준 파일을 함께 가져오고, 작업 영역·추천 규칙을 거기서 읽음', () => {
  const s = sandbox();
  toV4(s);
  const r = s.fresh('sync.js').pull(s.muninn, { commit: 'v4v4v4v' });
  assert.ok(r.ok, (r.errs || []).join('\n'));
  assert.ok(fs.existsSync(path.join(s.inst, 'standards', 'agent_settings.yaml')));
  const src = JSON.parse(fs.readFileSync(path.join(s.inst, 'standards', 'SOURCE.json')));
  assert.strictEqual(src.service, 'standards/services/agent_settings.yaml');
  const d = s.fresh('build.js').load();
  assert.strictEqual(d.wings.version, 4);
  assert.strictEqual(d.wings.profiles, undefined);
  assert.deepStrictEqual(d.profiles, d.service.profiles);
  assert.ok(d.profiles.length > 0 && Object.keys(d.rules).length > 0);
  execFileSync('node', [path.join(s.inst, 'build.js')]);
  const CAT = s.fresh('catalog.js');
  assert.deepStrictEqual(CAT.PROFILES, d.service.profiles);
  assert.deepStrictEqual(CAT.RULES, d.service.recommend);
  // 한 번 더 가져오면 바뀐 점 없음
  const r2 = s.fresh('sync.js').pull(s.muninn, { commit: 'v4v4v4v' });
  assert.ok(r2.ok && !r2.changed, (r2.errs || []).join('\n'));
});

test('wings v4 인데 서비스 기준 파일이 없으면 아무것도 쓰지 않음', () => {
  const s = sandbox();
  toV4(s);
  fs.unlinkSync(path.join(s.muninn, 'standards', 'services', 'agent_settings.yaml'));
  const before = fs.readFileSync(path.join(s.inst, 'standards', 'wings.yaml'), 'utf8');
  const r = s.fresh('sync.js').pull(s.muninn, { commit: 'x' });
  assert.strictEqual(r.ok, false);
  assert.ok(r.errs.some((e) => e.includes('wings v4 부터')), r.errs.join('\n'));
  assert.strictEqual(fs.readFileSync(path.join(s.inst, 'standards', 'wings.yaml'), 'utf8'), before);
});
