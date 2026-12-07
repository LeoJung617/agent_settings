// Claude 밖 에이전트(Codex, Gemini CLI, Grok Build) 설치. 실행: node --test installer/test
const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const CAT = require('../catalog.js');
const { generate, AGENTS } = require('../generator.js');
const { load, validate, AGENT_IDS } = require('../build.js');

const all = CAT.ITEMS.map((i) => i.id);
const FOUR = ['claude', 'codex', 'gemini', 'grok'];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-'));
const real = (n) => execFileSync('bash', ['-c', `command -v ${n}`]).toString().trim();

test('빌드 검사와 생성기가 같은 에이전트 목록을 씀', () => {
  assert.deepStrictEqual(Object.keys(AGENTS), AGENT_IDS);
});

test('모르는 에이전트·잘못된 gext 는 빌드가 막음', () => {
  const d = load();
  d.items = d.items.map((it) => (it.id === 'ponytail' ? { ...it, agents: ['claude', 'copilot'] } : it.id === 'unslop' ? { ...it, steps: [{ ...it.steps[0], gext: 'ftp://x' }] } : it));
  const errs = validate(d).join('\n');
  assert.match(errs, /ponytail: {2}모르는 에이전트 copilot/);
  assert.match(errs, /unslop: steps\[0\] gext/);
});

for (const osName of ['mac', 'linux', 'wsl']) {
  for (const scope of ['user', 'project']) {
    test(`bash 문법 (에이전트 4개): ${osName}/${scope}`, () => {
      const g = generate({ os: osName, agents: FOUR, desktop: true, scope, ids: all }, CAT);
      const f = path.join(tmp, `s-${osName}-${scope}.sh`);
      fs.writeFileSync(f, g.script);
      execFileSync('bash', ['-n', f]);
    });
  }
}

test('PowerShell (에이전트 4개): 스플래팅 실수 없음, npx MCP 는 cmd /c', () => {
  for (const scope of ['user', 'project']) {
    const g = generate({ os: 'windows', agents: FOUR, scope, ids: all }, CAT);
    assert.ok(g.script.includes("CodexMcp 'playwright' @('--','cmd','/c','npx'"));
    assert.ok(g.script.includes("GeminiMcp 'playwright' @('cmd','/c','npx'"));
    const bad = g.script.split(/\r\n/).filter((l) => !l.trim().startsWith('#')).map((l) => l.replace(/'[^']*'|"[^"]*"/g, '')).filter((l) => /(^|\s)@[A-Za-z]/.test(l) && !/@rest/.test(l));
    assert.deepStrictEqual(bad, []);
    const opens = (g.script.match(/\{/g) || []).length, closes = (g.script.match(/\}/g) || []).length;
    assert.strictEqual(opens, closes, '중괄호 짝');
  }
});

test('Codex 만 고르면 Claude 명령 없이, Claude 전용 항목은 이유와 함께 건너뜀', () => {
  const g = generate({ os: 'linux', agents: ['codex'], scope: 'user', ids: ['claude-code-setup', 'ponytail', 'playwright-mcp'] }, CAT);
  assert.deepStrictEqual(g.items.map((x) => x.it.id), ['ponytail', 'playwright-mcp']);
  assert.match(g.skipped.find((s) => s.id === 'claude-code-setup').why, /Codex CLI 에서는 쓸 수 없습니다 \(지원: Claude Code\)/);
  assert.doesNotMatch(g.script, /claude (plugin|mcp)/);
  assert.match(g.script, /codex_plugin 'DietrichGebert\/ponytail' 'ponytail@ponytail'/);
  assert.match(g.script, /Codex CLI를 새로 시작/);
});

test('일부 에이전트만 지원하는 항목은 나머지에서 빠졌다고 알림', () => {
  const g = generate({ os: 'linux', agents: ['claude', 'grok'], scope: 'user', ids: ['agency-agents'] }, CAT);
  assert.ok(g.notes.some((n) => n.includes('Agency Agents: Grok Build 에서는 쓸 수 없어')));
  assert.match(g.script, /--tool claude-code/);
  assert.doesNotMatch(g.script, /--tool (codex|gemini-cli)/);
});

test('Gemini: 확장이 있는 플러그인은 extensions install, 없으면 스킬만', () => {
  const g = generate({ os: 'mac', agents: ['gemini'], scope: 'user', ids: ['superpowers', 'unslop', 'supabase-mcp'] }, CAT);
  assert.match(g.script, /gemini_ext 'https:\/\/github.com\/obra\/superpowers'/);
  assert.match(g.script, /npx -y skills add heydamir\/unslop -g -a gemini-cli -y/);
  assert.ok(g.notes.some((n) => n.includes('Unslop: Gemini CLI에는 플러그인이 없어 스킬만')));
  assert.ok(g.notes.some((n) => n.includes('/mcp auth supabase')));
});

test('프로젝트 범위: 에이전트마다 되는 것과 안 되는 것을 알림', () => {
  const g = generate({ os: 'linux', agents: FOUR, scope: 'project', ids: ['ponytail', 'playwright-mcp', 'superpowers', 'instagram'] }, CAT);
  assert.match(g.script, /gemini mcp add -s "\$SCOPE"/);
  assert.match(g.script, /grok mcp add --scope project/);
  assert.match(g.script, /"\$PWD\/\.grok\/skills"/);
  assert.ok(g.notes.some((n) => n.startsWith('Codex는 플러그인·MCP를 프로젝트별로')));
  assert.ok(g.notes.some((n) => n.startsWith('Gemini CLI 확장은 사용자 범위')));
  assert.ok(g.notes.some((n) => n.startsWith('Grok Build 플러그인은 사용자 범위')));
});

function stubs(dir, log, present) {
  fs.mkdirSync(dir, { recursive: true });
  const stub = (name, body = '') => fs.writeFileSync(path.join(dir, name), `#!/bin/bash\necho "${name} $*" >> "${log}"\n${body}\n`, { mode: 0o755 });
  const has = (a) => present.includes(a);
  if (has('claude')) stub('claude', 'case "$*" in "--version") echo "2.1.300 (Claude Code)";; "mcp get"*) exit 1;; esac');
  if (has('codex')) stub('codex', 'case "$*" in "--version") echo "codex-cli 0.174.0";; "mcp get"*) exit 1;; esac');
  if (has('gemini')) stub('gemini', 'case "$*" in "--version") echo "0.72.1";; "mcp list"*) echo "Configured MCP servers:";; "extensions install https://github.com/obra/superpowers"*) echo "Extension \\"superpowers\\" is already installed. Please uninstall it first."; exit 1;; esac');
  if (has('grok')) stub('grok', 'case "$*" in "--version") echo "grok 0.2.120";; "mcp list"*) echo "no servers";; esac');
  stub('npx'); stub('uv'); stub('git', 'd="${@: -1}"; mkdir -p "$d/skills/ig-a" "$d/skills/other" "$d/scripts"; printf "#!/bin/bash\\nexit 0\\n" > "$d/scripts/install.sh"; chmod +x "$d/scripts/install.sh"');
  stub('agent-reach'); stub('graphify'); stub('npm'); stub('higgsfield'); stub('python3', 'if [ "$1 $2" = "-m venv" ]; then mkdir -p "$3/bin"; printf "#!/bin/bash\\nexit 0\\n" > "$3/bin/pip"; chmod +x "$3/bin/pip"; fi'); stub('docker'); stub('curl');
  for (const n of ['bash', 'node', 'mkdir', 'cp', 'mktemp', 'grep', 'head', 'tail', 'sort', 'dirname', 'basename', 'cat', 'sh', 'chmod', 'printf', 'tr', 'paste']) fs.symlinkSync(real(n), path.join(dir, n));
}

test('가짜 명령으로 에이전트 4개 설치를 끝까지 실행', () => {
  const bin = path.join(tmp, 'bin');
  const home = path.join(tmp, 'home');
  const log = path.join(tmp, 'calls.log');
  fs.mkdirSync(home, { recursive: true });
  stubs(bin, log, FOUR);
  const g = generate({ os: 'linux', agents: FOUR, scope: 'user', ids: all }, CAT);
  const f = path.join(tmp, 'run.sh');
  fs.writeFileSync(f, g.script);
  const out = execFileSync(path.join(bin, 'bash'), [f], { env: { PATH: bin, HOME: home }, input: '' }).toString();
  const calls = fs.readFileSync(log, 'utf8');
  // Claude 는 예전 그대로
  assert.match(calls, /claude plugin install ponytail --marketplace DietrichGebert\/ponytail --scope user/);
  // Codex: Claude 마켓플레이스를 추가하고 이름@마켓으로
  assert.match(calls, /codex plugin marketplace add DietrichGebert\/ponytail\ncodex plugin add ponytail@ponytail/);
  assert.match(calls, /codex plugin add superpowers@claude-plugins-official/);
  assert.doesNotMatch(calls, /codex plugin add claude-code-setup/);
  assert.match(calls, /codex mcp add playwright -- npx @playwright\/mcp@latest/);
  assert.match(calls, /codex mcp add supabase --url https:\/\/mcp.supabase.com\/mcp/);
  // Gemini: 확장 또는 스킬, MCP
  assert.match(calls, /gemini extensions install https:\/\/github.com\/DietrichGebert\/ponytail --consent/);
  assert.match(calls, /npx -y skills add heydamir\/unslop -g -a gemini-cli -y/);
  assert.doesNotMatch(calls, /skills add affaan-m\/ECC/, 'ECC 는 Gemini 미지원');
  assert.match(calls, /gemini mcp add -s user playwright npx @playwright\/mcp@latest/);
  assert.match(calls, /gemini mcp add -s user supabase -t http https:\/\/mcp.supabase.com\/mcp/);
  // Grok
  assert.match(calls, /grok plugin marketplace add DietrichGebert\/ponytail\ngrok plugin install ponytail --trust\ngrok plugin enable ponytail/);
  assert.match(calls, /grok mcp add playwright -- npx @playwright\/mcp@latest/);
  assert.match(calls, /grok mcp add supabase --transport http https:\/\/mcp.supabase.com\/mcp/);
  // 공용: 스킬은 한 번에, 에이전트별 연결 명령
  assert.match(calls, /npx -y skills add mvanhorn\/last30days-skill -g -a claude-code -a codex -a gemini-cli -a grok -y/);
  for (const p of ['graphify install\n', 'graphify install --platform codex', 'graphify install --platform gemini', 'graphify install --platform agents']) assert.ok(calls.includes(p), p);
  assert.match(calls, /npx -y claude-mem install --ide codex/);
  for (const d of ['.claude/skills/ig-a', '.agents/skills/ig-a', '.grok/skills/ig-a']) assert.ok(fs.existsSync(path.join(home, d)), d);
  assert.strictEqual((calls.match(/agent-reach setup/g) || []).length, 1, '공용 단계는 한 번만');
  assert.doesNotMatch(out, /실패/);
  assert.match(out, /이미 설치|already installed/, '이미 있는 Gemini 확장은 실패로 치지 않음');
});

test('에이전트 CLI 가 없으면 그 에이전트 항목만 건너뜀 (실패 아님)', () => {
  const bin = path.join(tmp, 'bin-nogrok');
  const home = path.join(tmp, 'home2');
  const log = path.join(tmp, 'calls2.log');
  fs.mkdirSync(home, { recursive: true });
  stubs(bin, log, ['codex']);
  const g = generate({ os: 'linux', agents: ['codex', 'grok'], scope: 'user', ids: ['ponytail', 'playwright-mcp'], agent: true }, CAT);
  const f = path.join(tmp, 'run2.sh');
  fs.writeFileSync(f, g.script);
  const out = execFileSync(path.join(bin, 'bash'), [f], { env: { PATH: bin, HOME: home }, input: '' }).toString();
  assert.match(out, /Grok Build 없이 진행합니다/);
  assert.match(out, /건너뜀.*Grok Build 항목/);
  assert.doesNotMatch(out, /실패/);
  assert.match(fs.readFileSync(log, 'utf8'), /codex plugin add ponytail@ponytail/);
});

test('recommend --for codex: Codex 에서 못 쓰는 기본 장비는 빼고 알림', () => {
  const { recommend } = require('../cli.js');
  const r = recommend(fs.mkdtempSync(path.join(os.tmpdir(), 'ag-empty-')), '', ['codex']);
  assert.ok(!r.items.some((x) => x.id === 'claude-code-setup'));
  assert.deepStrictEqual(r.unsupported.map((x) => x.id), ['claude-code-setup']);
  assert.ok(r.items.some((x) => x.id === 'superpowers'));
  const out = execFileSync('node', [path.join(__dirname, '..', 'cli.js'), 'script', '--ids', 'ponytail', '--for', 'codex,grok', '--os', 'linux']).toString();
  assert.match(out, /대상 codex,grok/);
  assert.throws(() => execFileSync('node', [path.join(__dirname, '..', 'cli.js'), 'script', '--ids', 'ponytail', '--for', 'copilot'], { stdio: 'pipe' }));
});

test('게임 도구: Claude 폴더에 까는 sprite-gen 은 Codex·Gemini 에서 빠지고, Godot 스킬은 모두에', () => {
  const g = generate({ os: 'linux', agents: ['codex', 'gemini'], scope: 'user', ids: ['sprite-gen', 'game-studios', 'gdas-godot'] }, CAT);
  assert.deepStrictEqual(g.items.map((x) => x.it.id), ['gdas-godot']);
  assert.ok(g.skipped.some((s) => s.id === 'sprite-gen') && g.skipped.some((s) => s.id === 'game-studios'));
  assert.match(g.script, /skills add thedivergentai\/Game-Dev-Agentic-Skills\/skills\/godot-master -g -a codex -a gemini-cli -y/);
});
