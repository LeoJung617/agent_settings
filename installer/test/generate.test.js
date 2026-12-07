// 실행: node --test installer/test
const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const CAT = require('../catalog.js');
const { generate } = require('../generator.js');

const all = CAT.ITEMS.map((i) => i.id);
const core = CAT.ITEMS.filter((i) => i.tier === 'core').map((i) => i.id);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-'));

test('카탈로그: id·번호 중복 없음', () => {
  assert.ok(CAT.ITEMS.length >= 1);
  assert.strictEqual(new Set(all).size, CAT.ITEMS.length);
  assert.strictEqual(new Set(CAT.ITEMS.map((i) => i.no)).size, CAT.ITEMS.length);
  const pids = new Set(CAT.PROFILES.map((p) => p.id));
  for (const it of CAT.ITEMS) {
    for (const p of it.profiles) assert.ok(pids.has(p), `${it.id} 의 작업영역 ${p}`);
    for (const f of it.flags) assert.ok(CAT.FLAGS[f], `${it.id} 의 배지 ${f}`);
    for (const n of it.needs) assert.ok(CAT.NEEDS[n], `${it.id} 의 준비물 ${n}`);
    assert.ok(it.what && it.line && it.repo, it.id);
  }
});

for (const osName of ['mac', 'linux', 'wsl']) {
  for (const scope of ['user', 'project']) {
    for (const ids of [core, all]) {
      test(`bash 문법: ${osName}/${scope}/${ids.length}개`, () => {
        const g = generate({ os: osName, code: true, desktop: true, scope, ids }, CAT);
        const f = path.join(tmp, `s-${osName}-${scope}-${ids.length}.sh`);
        fs.writeFileSync(f, g.script);
        execFileSync('bash', ['-n', f]);
        const pf = f + '.paste';
        fs.writeFileSync(pf, g.paste);
        execFileSync('bash', ['-n', pf]);
      });
    }
  }
}

test('Windows는 bash 전용 항목을 건너뛰고 이유를 남김', () => {
  const g = generate({ os: 'windows', code: true, desktop: false, scope: 'user', ids: all }, CAT);
  const names = g.skipped.map((s) => s.id);
  assert.ok(names.includes('freellmapi') && names.includes('agency-agents') && names.includes('craft-anything'));
  assert.ok(g.script.includes("'cmd','/c','npx'"), 'npx MCP는 cmd /c 로 감쌈');
  assert.ok(!g.script.split(/\r\n/).some((l) => l.startsWith("'@")), "here-string 을 끊는 줄이 없음");
  // PowerShell 에서 따옴표 없는 @이름 은 스플래팅으로 해석됨
  const bad = g.script.split(/\r\n/).filter((l) => !l.trim().startsWith('#')).map((l) => l.replace(/'[^']*'|"[^"]*"/g, '')).filter((l) => /(^|\s)@[A-Za-z]/.test(l) && !/@rest/.test(l));
  assert.deepStrictEqual(bad, []);
});

test('Desktop 단독: MCP 있는 항목만, 나머지는 건너뜀 안내', () => {
  const g = generate({ os: 'mac', code: false, desktop: true, scope: 'user', ids: ['playwright-mcp', 'superpowers', 'supabase-mcp'] }, CAT);
  assert.deepStrictEqual(g.items.map((x) => x.it.id), ['playwright-mcp', 'supabase-mcp']);
  assert.ok(g.skipped.some((s) => s.id === 'superpowers'));
  assert.ok(g.notes.some((n) => n.includes('mcp.supabase.com')));
});

test('Linux 는 Desktop 선택을 무시, WSL 은 Windows Desktop 에 연결', () => {
  const g = generate({ os: 'linux', code: true, desktop: true, scope: 'user', ids: ['playwright-mcp'] }, CAT);
  assert.strictEqual(g.desktop, false);
  assert.ok(!g.script.includes('claude_desktop_config'));
  const w = generate({ os: 'wsl', code: true, desktop: true, scope: 'user', ids: ['playwright-mcp', 'superpowers'] }, CAT);
  assert.strictEqual(w.desktop, true);
  assert.match(w.script, /wsl\.exe/);
  assert.ok(w.notes.some((n) => n.includes('플러그인은 Desktop의 WSL 세션에서 지원되지 않습니다')));
});

test('Desktop 채팅: 원격 MCP 는 mcp-remote 로, 스킬은 업로드용 zip 안내', () => {
  const g = generate({ os: 'windows', code: true, desktop: true, scope: 'user', ids: ['supabase-mcp', 'last30days'] }, CAT);
  assert.match(g.script, /'supabase' -NotePropertyValue \(\[pscustomobject\]@\{ command = 'cmd'; args = @\('\/c','npx','-y','mcp-remote','https:\/\/mcp\.supabase\.com\/mcp'\)/);
  assert.match(g.script, /Compress-Archive/);
  assert.ok(g.notes.some((n) => n.includes('스킬 업로드')));
  const noCode = generate({ os: 'mac', code: false, desktop: true, scope: 'user', ids: ['last30days'] }, CAT);
  assert.ok(!noCode.script.includes('skill_zips'), '스킬을 설치하지 않으면 zip 도 없음');
});

test('가짜 명령으로 bash 스크립트를 끝까지 실행', () => {
  const bin = path.join(tmp, 'bin');
  const home = path.join(tmp, 'home');
  fs.mkdirSync(bin, { recursive: true });
  fs.mkdirSync(path.join(home, 'Library/Application Support/Claude'), { recursive: true });
  fs.writeFileSync(path.join(home, 'Library/Application Support/Claude/claude_desktop_config.json'), JSON.stringify({ mcpServers: { keep: { command: 'x' } }, other: 1 }));
  const log = path.join(tmp, 'calls.log');
  const stub = (name, body = '') => fs.writeFileSync(path.join(bin, name), `#!/bin/bash\necho "${name} $*" >> "${log}"\n${body}\n`, { mode: 0o755 });
  stub('claude', 'case "$*" in "--version") echo "2.1.300 (Claude Code)";; "mcp get"*) exit 1;; esac');
  stub('npx'); stub('uv'); stub('git', 'd="${@: -1}"; mkdir -p "$d/skills/ig-a" "$d/skills/other" "$d/scripts"; printf "#!/bin/bash\\nexit 0\\n" > "$d/scripts/install.sh"; chmod +x "$d/scripts/install.sh"');
  stub('agent-reach'); stub('graphify'); stub('npm'); stub('higgsfield'); stub('python3', 'if [ "$1 $2" = "-m venv" ]; then mkdir -p "$3/bin"; printf "#!/bin/bash\\nexit 0\\n" > "$3/bin/pip"; chmod +x "$3/bin/pip"; fi'); stub('docker'); stub('curl');
  const real = (n) => execFileSync('bash', ['-c', `command -v ${n}`]).toString().trim();
  for (const n of ['bash', 'node', 'mkdir', 'cp', 'mktemp', 'grep', 'head', 'sort', 'dirname', 'basename', 'cat', 'sh', 'chmod', 'printf', 'tr', 'paste']) fs.symlinkSync(real(n), path.join(bin, n));
  const g = generate({ os: 'mac', code: true, desktop: true, scope: 'user', ids: all }, CAT);
  const f = path.join(tmp, 'run.sh');
  fs.writeFileSync(f, g.script);
  const out = execFileSync(path.join(bin, 'bash'), [f], { env: { PATH: bin, HOME: home }, input: '' }).toString();
  const calls = fs.readFileSync(log, 'utf8');
  assert.match(calls, /claude plugin install superpowers@claude-plugins-official --scope user/);
  assert.match(calls, /git clone --depth 1 https:\/\/github\.com\/aldegad\/sprite-gen\.git .*\.claude\/skills\/sprite-gen/);
  assert.match(calls, /npx -y skills add thedivergentai\/Game-Dev-Agentic-Skills\/skills\/godot-master -g -a claude-code -y/);
  assert.match(calls, /claude plugin install ponytail --marketplace DietrichGebert\/ponytail --scope user/);
  assert.match(calls, /claude mcp add --scope user playwright -- npx @playwright\/mcp@latest/);
  assert.match(calls, /claude mcp add --scope user supabase --transport http https:\/\/mcp.supabase.com\/mcp/);
  assert.match(calls, /npx -y skills add mvanhorn\/last30days-skill -g -a claude-code -y/);
  assert.ok(fs.existsSync(path.join(home, '.claude/skills/ig-a')), '인스타 스킬 복사');
  assert.ok(!fs.existsSync(path.join(home, '.claude/skills/other')), '패턴 밖 폴더는 복사 안 함');
  const cfg = JSON.parse(fs.readFileSync(path.join(home, 'Library/Application Support/Claude/claude_desktop_config.json'), 'utf8'));
  assert.deepStrictEqual(Object.keys(cfg.mcpServers).sort(), ['blender', 'higgsfield', 'keep', 'playwright', 'supabase']);
  assert.deepStrictEqual(cfg.mcpServers.supabase, { command: 'npx', args: ['-y', 'mcp-remote', 'https://mcp.supabase.com/mcp'] });
  assert.strictEqual(cfg.other, 1);
  assert.ok(fs.existsSync(path.join(home, 'Library/Application Support/Claude/claude_desktop_config.json.bak')));
  assert.doesNotMatch(out, /실패/);
  assert.match(out, /결과/);
});

test('구버전 Claude Code 는 마켓플레이스 추가 후 이름@마켓으로 설치', () => {
  const bin = path.join(tmp, 'bin2');
  fs.mkdirSync(bin);
  const log = path.join(tmp, 'calls2.log');
  fs.writeFileSync(path.join(bin, 'claude'), `#!/bin/bash\necho "claude $*" >> "${log}"\n[ "$1" = "--version" ] && echo "2.1.100 (Claude Code)"\nexit 0\n`, { mode: 0o755 });
  const real = (n) => execFileSync('bash', ['-c', `command -v ${n}`]).toString().trim();
  for (const n of ['bash', 'grep', 'head', 'sort']) fs.symlinkSync(real(n), path.join(bin, n));
  const g = generate({ os: 'linux', code: true, desktop: false, scope: 'project', ids: ['ponytail'] }, CAT);
  const f = path.join(tmp, 'run2.sh');
  fs.writeFileSync(f, g.script);
  execFileSync(path.join(bin, 'bash'), [f], { env: { PATH: bin, HOME: tmp } });
  const calls = fs.readFileSync(log, 'utf8');
  assert.match(calls, /claude plugin marketplace add DietrichGebert\/ponytail/);
  assert.match(calls, /claude plugin install ponytail@ponytail --scope project/);
});

test('WSL: 가짜 Windows 명령으로 Desktop 설정과 스킬 zip 을 끝까지 만듦', () => {
  const t = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'wsl-'));
  const bin = path.join(t, 'bin');
  const home = path.join(t, 'home');
  const win = path.join(t, 'c');
  const appdata = path.join(win, 'AppData/Roaming');
  const pkg = path.join(win, 'AppData/Local/Packages/Claude_abc');
  fs.mkdirSync(bin, { recursive: true });
  fs.mkdirSync(path.join(pkg, 'LocalCache/Roaming/Claude'), { recursive: true });
  fs.mkdirSync(path.join(win, 'Desktop'), { recursive: true });
  fs.mkdirSync(path.join(home, '.claude/skills/my-skill'), { recursive: true });
  fs.writeFileSync(path.join(home, '.claude/skills/my-skill/SKILL.md'), '---\nname: my-skill\n---\n');
  const stub = (name, body) => fs.writeFileSync(path.join(bin, name), `#!/bin/bash\n${body}\n`, { mode: 0o755 });
  stub('claude', 'case "$*" in "--version") echo "2.1.300 (Claude Code)";; "mcp get"*) exit 1;; esac');
  stub('npx', ''); stub('uv', ''); stub('uvx', '');
  stub('cmd.exe', `case "$*" in *LOCALAPPDATA*) printf 'C:\\\\LOCALAPPDATA\\r\\n';; *APPDATA*) printf 'C:\\\\APPDATA\\r\\n';; esac`);
  stub('powershell.exe', "printf 'C:\\\\DESKTOP\\r\\n'");
  stub('wslpath', `case "$1" in *LOCALAPPDATA*) echo "${win}/AppData/Local";; *APPDATA*) echo "${appdata}";; *DESKTOP*) echo "${win}/Desktop";; esac`);
  const real = (n) => execFileSync('bash', ['-c', `command -v ${n}`]).toString().trim();
  for (const n of ['bash', 'node', 'mkdir', 'cp', 'mktemp', 'grep', 'head', 'sort', 'dirname', 'basename', 'cat', 'sh', 'chmod', 'printf', 'tr', 'paste', 'python3']) fs.symlinkSync(real(n), path.join(bin, n));
  const g = generate({ os: 'wsl', code: true, desktop: true, scope: 'user', ids: ['playwright-mcp', 'blender-mcp', 'supabase-mcp', 'last30days'] }, CAT);
  const f = path.join(t, 'run.sh');
  fs.writeFileSync(f, g.script);
  const out = execFileSync(path.join(bin, 'bash'), [f], { env: { PATH: bin, HOME: home, WSL_DISTRO_NAME: 'Ubuntu-24.04' }, input: '' }).toString();
  assert.doesNotMatch(out, /실패/, out);
  for (const cfgPath of [path.join(appdata, 'Claude/claude_desktop_config.json'), path.join(pkg, 'LocalCache/Roaming/Claude/claude_desktop_config.json')]) {
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    assert.deepStrictEqual(Object.keys(cfg.mcpServers).sort(), ['blender', 'playwright', 'supabase']);
    const pw = cfg.mcpServers.playwright;
    assert.strictEqual(pw.command, 'wsl.exe');
    assert.deepStrictEqual(pw.args.slice(0, 5), ['-d', 'Ubuntu-24.04', '--', 'bash', '-lc']);
    assert.match(pw.args[5], new RegExp(`^export PATH='${bin}(:[^']*)?:${home}/.local/bin':"\\$PATH"; exec 'npx' '@playwright/mcp@latest'$`));
    // 감싼 명령을 실제 bash 로 풀어 보면 원래 명령이 됨
    const echoed = execFileSync('bash', ['-c', pw.args[5].replace('exec ', 'printf "%s|" ')]).toString();
    assert.strictEqual(echoed, 'npx|@playwright/mcp@latest|');
  }
  const zip = path.join(win, 'Desktop/Claude 스킬 업로드/my-skill.zip');
  assert.ok(fs.existsSync(zip), out);
  const names = execFileSync('python3', ['-c', 'import zipfile,sys; print("\\n".join(zipfile.ZipFile(sys.argv[1]).namelist()))', zip]).toString();
  assert.match(names, /^my-skill\/SKILL\.md$/m, '압축 안에 스킬 폴더가 통째로');
});
