/*
 * 선택한 항목으로 설치 스크립트를 만듭니다. Claude 뿐 아니라 Codex(OpenAI), Gemini CLI(Google), Grok Build(xAI) 에도 설치합니다.
 *   generate({ os, agents, desktop, scope, ids }, CATALOG)
 *     os      'windows' | 'mac' | 'linux' | 'wsl'
 *     agents  설치할 에이전트 목록: 'claude' | 'codex' | 'gemini' | 'grok' (예전 code: true 는 ['claude'] 와 같음)
 *     desktop Claude Desktop 채팅 앱에도 붙일지 (windows, mac, wsl). MCP는 설정 파일에 넣고,
 *             원격 MCP는 mcp-remote 로 다리 놓고, 스킬은 업로드용 zip 을 만듭니다.
 *             wsl 이면 WSL 안에 설치한 MCP를 wsl.exe 로 감싸 Windows Desktop 설정에 넣습니다.
 *     scope   'user'(내 모든 프로젝트) | 'project'(지금 폴더만)
 *     ids     설치할 항목 id 목록
 *     agent   true 면 에이전트가 실행하는 모드: 묻는 단계·로그인 단계는 빼고 안내로 돌림
 *   반환: { shell, filename, script, paste, runHint, items, skipped, notes, needs, agents }
 *
 * 항목 데이터의 단계(steps)는 Claude 기준으로 적혀 있고, 에이전트마다 아래처럼 옮겨 설치합니다.
 *   plugin   Claude: claude plugin install · Codex: codex plugin marketplace add + codex plugin add (Claude 마켓플레이스를 그대로 읽음)
 *            Grok: grok plugin marketplace add + grok plugin install --trust · Gemini: 단계의 gext(확장 저장소)가 있으면
 *            gemini extensions install, 없으면 항목 저장소의 스킬만 npx skills add 로 (훅·명령은 빠짐)
 *   mcp      claude / codex / gemini / grok 각자의 mcp add
 *   skills   npx skills add … -a claude-code -a codex -a gemini-cli -a grok (한 번에)
 *   clone    에이전트별 스킬 폴더로 복사
 *   run      agents 가 없으면 한 번만 실행, 있으면 그 에이전트를 골랐을 때만 실행
 *   항목의 agents 가 있으면 그 에이전트만 지원합니다 (없으면 전부).
 */
(function (root) {
  const ONESHOT_MIN = '2.1.292'; // claude plugin install --marketplace 를 쓰는 최소 버전

  // 설치 대상 에이전트. skills 는 npx skills 의 --agent 값, skillDir 은 스킬 폴더(사용자 범위는 ~/ 아래, 프로젝트 범위는 폴더 안)
  const AGENTS = {
    claude: { cli: 'claude', skills: 'claude-code', skillDir: '.claude/skills', node: false,
      install: { sh: 'curl -fsSL https://claude.ai/install.sh | bash', ps: 'irm https://claude.ai/install.ps1 | iex' },
      reload: '{name}를 새로 시작하거나, 열려 있는 세션에서 /reload-plugins 를 입력하세요.' },
    codex: { cli: 'codex', skills: 'codex', skillDir: '.agents/skills', node: true,
      install: { sh: 'npm i -g @openai/codex', ps: "npm i -g '@openai/codex'" },
      reload: '{name}를 새로 시작하세요. 플러그인은 /plugins, MCP는 /mcp 에서 확인합니다.' },
    gemini: { cli: 'gemini', skills: 'gemini-cli', skillDir: '.agents/skills', node: true,
      install: { sh: 'npm i -g @google/gemini-cli', ps: "npm i -g '@google/gemini-cli'" },
      reload: '{name}를 새로 시작하세요. /extensions list, /skills list, /mcp 로 확인합니다.' },
    grok: { cli: 'grok', skills: 'grok', skillDir: '.grok/skills', node: false,
      install: { sh: 'curl -fsSL https://x.ai/cli/install.sh | bash', ps: 'irm https://x.ai/cli/install.ps1 | iex' },
      reload: '{name}를 새로 시작하세요. grok inspect 로 불러온 플러그인·스킬·MCP를 확인합니다.' },
  };
  // 이름(name)과 회사(vendor)는 rules.yaml engines 가 정합니다 (catalog.js ENGINES). 여기는 설치 방법만 둡니다.
  const CAT = root.CATALOG || (typeof require === 'function' ? require('./catalog.js') : null);
  for (const e of (CAT && CAT.ENGINES) || []) if (AGENTS[e.id]) Object.assign(AGENTS[e.id], { name: e.product, vendor: e.company });
  const AGENT_IDS = Object.keys(AGENTS);
  const ghShort = (url) => { const m = /^https:\/\/github\.com\/([^/]+\/[^/#?]+?)(?:\.git)?\/?$/.exec(url || ''); return m ? m[1] : null; };

  function targetsOf(opts) {
    if (Array.isArray(opts.agents)) return AGENT_IDS.filter((a) => opts.agents.includes(a));
    return opts.code === false || (opts.code === undefined && opts.desktop) ? [] : ['claude'];
  }

  // 항목 하나를 고른 에이전트들에 맞는 설치 동작(act) 목록으로 바꿉니다.
  function actsOf(it, sup) {
    const acts = [];
    for (const s of it.steps) {
      const on = sup.filter((a) => !s.agents || s.agents.includes(a));
      if (!on.length) continue;
      if (s.op === 'plugin') {
        for (const a of on) {
          if (a !== 'gemini') { acts.push({ ...s, agent: a }); continue; }
          if (s.gext) acts.push({ op: 'gext', url: s.gext, agent: a, name: s.name });
          else if (ghShort(it.repo)) acts.push({ op: 'skills', args: ghShort(it.repo), agents: ['gemini'], fromPlugin: true });
        }
      } else if (s.op === 'mcp' || s.op === 'mcphttp') on.forEach((a) => acts.push({ ...s, agent: a }));
      else if (s.op === 'skills' || s.op === 'clone') acts.push({ ...s, agents: on });
      else if (s.op === 'run') acts.push({ ...s, agent: s.agents ? on : null });
    }
    // clone 은 에이전트별 스킬 폴더로 (같은 폴더를 쓰는 에이전트는 한 번만)
    acts.filter((x) => x.op === 'clone').forEach((x) => {
      x.dests = [...new Set(x.agents.map((a) => (x.to === 'skills' ? AGENTS[a].skillDir : `.claude/${x.to}`)))];
    });
    return acts;
  }

  function plan(opts, CAT) {
    const os = opts.os;
    const win = os === 'windows';
    const desktopOk = os === 'windows' || os === 'mac' || os === 'wsl';
    const desktop = !!opts.desktop && desktopOk;
    const agents = targetsOf(opts);
    const has = (a) => agents.includes(a);
    const code = agents.length > 0;
    const scope = opts.scope === 'project' ? 'project' : 'user';
    const chosen = CAT.ITEMS.filter((it) => opts.ids.includes(it.id));
    const items = [];
    const skipped = [];
    const notes = [];
    const needs = new Set();
    const label = (a) => AGENTS[a].name;
    for (const it of chosen) {
      const sup = agents.filter((a) => !it.agents || it.agents.includes(a));
      const unsup = agents.filter((a) => !sup.includes(a));
      if (unsup.length && sup.length) notes.push(`${it.name}: ${unsup.map(label).join(', ')} 에서는 쓸 수 없어 건너뜁니다.`);
      const all = code ? actsOf(it, sup) : [];
      const interactive = (s) => opts.agent && s.op === 'run' && s.interactive;
      all.filter(interactive).forEach((s) => notes.push(`${it.name}: 터미널에서 직접 실행 → ${win ? s.ps : s.sh}`));
      const blocked = all.filter((s) => win && s.op === 'run' && s.ps === null);
      const acts = blocked.length ? [] : all.filter((s) => !interactive(s));
      const dMcp = desktop && deskMcp(it);
      const dConn = false;
      if (blocked.length) skipped.push({ id: it.id, name: it.name, why: blocked[0].why || 'Windows에서는 자동 설치할 수 없습니다.' });
      else if (code && it.steps.length === 0) skipped.push({ id: it.id, name: it.name, why: '자동 설치 대상이 아닙니다. 아래 안내를 따르세요.' });
      else if (code && !sup.length && !dMcp) skipped.push({ id: it.id, name: it.name, why: `${agents.map(label).join(', ')} 에서는 쓸 수 없습니다 (지원: ${(it.agents || []).map(label).join(', ')}).` });
      else if (!code && !it.desktop) skipped.push({ id: it.id, name: it.name, why: 'Desktop 채팅에는 MCP와 스킬만 붙일 수 있습니다. Claude Code를 같이 고르면 Desktop의 Code 탭에서 쓸 수 있고, 스킬은 채팅용 업로드 파일도 만들어 드립니다.' });
      const useCode = acts.length > 0;
      if (!useCode && !dMcp && !dConn) {
        if (it.after && (code || it.desktop)) notes.push(...it.after.map((a) => `${it.name}: ${a}`));
        continue;
      }
      const itNeeds = new Set(useCode ? it.needs : []);
      if (dMcp) {
        const c = dMcp.command;
        if (c === 'npx') itNeeds.add('node');
        if (c === 'uvx') itNeeds.add('uv');
      }
      if (acts.some((s) => s.op === 'skills')) itNeeds.add('node');
      if (acts.some((s) => s.op === 'clone' || s.op === 'gext')) itNeeds.add('git');
      itNeeds.forEach((n) => needs.add(n));
      items.push({ it, steps: acts, dMcp, dConn, needs: [...itNeeds] });
      if (dMcp && os === 'wsl' && it.desktop.wslNote) notes.push(`${it.name} (Desktop 채팅): ${it.desktop.wslNote}`);
      if (dMcp && it.desktop.connector) notes.push(`${it.name}: Desktop 채팅에서 처음 쓸 때 브라우저 로그인 창이 뜹니다 (mcp-remote 로 연결). 공식 커스텀 커넥터(설정 → 커넥터 → ${it.desktop.connector})로 따로 추가하면 중복되니 하나만 쓰세요.`);
      if (useCode && it.after) notes.push(...it.after.map((a) => `${it.name}: ${a}`));
      if (acts.some((s) => s.fromPlugin)) notes.push(`${it.name}: Gemini CLI에는 플러그인이 없어 스킬만 설치했습니다. 훅·명령·에이전트 기능은 빠집니다.`);
      acts.filter((s) => s.op === 'mcphttp' && s.agent === 'codex').forEach((s) => notes.push(`${it.name} (Codex): 로그인 → codex mcp login ${s.name}`));
      acts.filter((s) => s.op === 'mcphttp' && s.agent === 'gemini').forEach((s) => notes.push(`${it.name} (Gemini CLI): Gemini CLI 안에서 /mcp auth ${s.name} 로 로그인하세요.`));
    }
    const skillZip = desktop && has('claude') && items.some((x) => x.steps.some((s) => (s.op === 'skills' || (s.op === 'clone' && s.to === 'skills')) && s.agents.includes('claude')));
    if (skillZip) notes.push(`Desktop 채팅에서도 스킬을 쓰려면: Desktop 앱 → 사용자 지정(Customize) → 스킬 → + → 스킬 업로드 에서 바탕화면 "${SKILL_DIR}" 폴더의 zip 을 올리세요 (코드 실행이 켜져 있어야 함). 올린 스킬은 같은 계정의 Claude Code에도 동기화되어 두 번 보일 수 있습니다. 싫으면 Claude Code 설정에 "syncClaudeAiSkills": false.`);
    if (os === 'wsl' && has('claude')) notes.push('Desktop 앱 Code 탭에서 쓰려면 환경 선택에서 WSL의 배포판을 고르세요. 여기서 설치한 스킬·MCP는 그 세션에서 쓰이지만, 플러그인은 Desktop의 WSL 세션에서 지원되지 않습니다. 플러그인까지 쓰려면 Windows용으로도 한 번 설치하세요.');
    if (os === 'wsl' && desktop && items.some((x) => x.dMcp)) notes.push('Desktop 채팅의 MCP는 WSL 안의 것을 wsl.exe 로 불러 씁니다. WSL에서 node·uv 를 지우거나 옮기면 다시 실행하세요.');
    const used = (a, ops) => items.some((x) => x.steps.some((s) => s.agent === a && ops.includes(s.op)));
    if (scope === 'project' && used('codex', ['plugin', 'mcp', 'mcphttp'])) notes.push('Codex는 플러그인·MCP를 프로젝트별로 나눠 설치하는 명령이 없어 사용자 범위(~/.codex)에 설치했습니다. 스킬은 이 폴더의 .agents/skills 에 들어갑니다.');
    if (scope === 'project' && used('gemini', ['gext'])) notes.push('Gemini CLI 확장은 사용자 범위(~/.gemini/extensions)에만 설치됩니다. MCP와 스킬은 이 폴더에 들어갑니다.');
    if (scope === 'project' && used('grok', ['plugin'])) notes.push('Grok Build 플러그인은 사용자 범위(~/.grok/plugins)에 설치했습니다. MCP는 이 폴더의 .grok/config.toml 에 들어갑니다.');
    if (has('grok') && has('claude')) notes.push('Grok Build는 Claude Code 설정(~/.claude 의 스킬·MCP)도 읽습니다. 같은 이름이 두 번 보이면 하나만 남기세요.');
    if (used('grok', ['plugin'])) notes.push('Grok Build 플러그인은 설치 뒤 꺼져 있을 수 있습니다. grok plugin list 로 보고 꺼져 있으면 grok plugin enable <이름>.');
    return { os, win, code, agents, desktop, desktopOk, skillZip, agent: !!opts.agent, scope, items, skipped, notes, needs: [...needs] };
  }

  const SKILL_DIR = 'Claude 스킬 업로드';
  // Desktop 채팅용 MCP. 원격(HTTP) MCP는 mcp-remote 로 stdio 다리를 놓습니다.
  function deskMcp(it) {
    if (!it.desktop) return null;
    if (it.desktop.mcp) return it.desktop.mcp;
    if (it.desktop.connector) return { command: 'npx', args: ['-y', 'mcp-remote', it.desktop.connector] };
    return null;
  }
  const deskName = (x) => (x.it.steps.find((s) => s.op === 'mcp' || s.op === 'mcphttp') || {}).name || x.it.id;

  /* ---------- 공통 유틸 ---------- */
  const shq = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;
  const psq = (s) => `'${String(s).replace(/'/g, "''")}'`;
  const has = (p, a) => p.agents.includes(a);
  const usesPlugin = (p, a) => p.items.some((x) => x.steps.some((s) => s.op === 'plugin' && s.agent === a));
  const usesOfficial = (p, CAT) => p.items.some((x) => x.steps.some((s) => s.op === 'plugin' && s.agent === 'claude' && s.src === CAT.OFFICIAL));
  const skillFlags = (agents) => agents.map((a) => `-a ${AGENTS[a].skills}`).join(' ');

  /* ---------- bash (macOS, Linux, WSL) ---------- */
  function bash(p, CAT, stamp) {
    const L = [];
    const g = p.scope === 'user';
    L.push('#!/usr/bin/env bash');
    L.push(`# AI 에이전트 원클릭 세팅 · ${stamp} · ${p.os} · 범위 ${p.scope} · 대상 ${p.agents.join(',') || '없음'}${p.desktop ? ' + Claude Desktop 채팅' : ''}`);
    L.push('# 이 파일은 설치 도우미 화면에서 만든 것입니다. 실행 전에 내용을 훑어보세요.');
    L.push('set -u');
    L.push(`SCOPE=${p.scope}`);
    L.push('OK=(); FAIL=(); SKIP=()');
    L.push("B=$'\\e[1m'; G=$'\\e[32m'; R=$'\\e[31m'; Y=$'\\e[33m'; C=$'\\e[36m'; N=$'\\e[0m'");
    L.push('have() { command -v "$1" >/dev/null 2>&1; }');
    L.push('step() { local label="$1"; shift; printf "\\n%s▶ %s%s\\n" "$C" "$label" "$N"; if "$@"; then OK+=("$label"); else printf "%s  실패: %s%s\\n" "$R" "$label" "$N"; FAIL+=("$label"); fi; }');
    L.push('run() { bash -c "$1"; }');
    L.push('skip() { printf "%s  건너뜀: %s (%s)%s\\n" "$Y" "$1" "$2" "$N"; SKIP+=("$1 · $2"); }');
    L.push('ask() { local a; read -r -p "$1 [y/N] " a </dev/tty || return 1; [[ "$a" =~ ^[Yy] ]]; }');
    L.push('ensure_uv() { have uv && return 0; echo "uv 설치 중..."; curl -LsSf https://astral.sh/uv/install.sh | sh && export PATH="$HOME/.local/bin:$PATH"; have uv; }');
    L.push('need() { local t; for t in "$@"; do case "$t" in');
    L.push('  node) have node && have npx || { MISSING="Node.js"; return 1; } ;;');
    L.push('  uv) ensure_uv || { MISSING="uv"; return 1; } ;;');
    L.push('  git) have git || { MISSING="Git"; return 1; } ;;');
    L.push('  python) have python3 || { MISSING="Python 3"; return 1; } ;;');
    L.push('  docker) have docker || { MISSING="Docker"; return 1; } ;;');
    L.push('esac; done; }');
    L.push('');
    L.push('printf "%s== AI 에이전트 원클릭 세팅 ==%s\\n" "$B" "$N"');
    if (p.scope === 'project') L.push('printf "프로젝트 범위로 설치합니다. 대상 폴더: %s\\n" "$PWD"');
    if (p.os === 'wsl') {
      L.push('if ! grep -qi microsoft /proc/version 2>/dev/null; then printf "%sWSL이 아닌 것 같습니다. 그래도 계속합니다.%s\\n" "$Y" "$N"; fi');
      L.push('for t in node claude codex gemini grok; do p="$(command -v $t 2>/dev/null || true)"; case "$p" in /mnt/*) printf "%s주의: %s 가 Windows 쪽(%s)을 가리킵니다. WSL 안에 따로 설치해야 제대로 동작합니다.%s\\n" "$Y" "$t" "$p" "$N";; esac; done');
    }
    const OKV = { claude: 'CLAUDE_OK', codex: 'CODEX_OK', gemini: 'GEMINI_OK', grok: 'GROK_OK' };
    if (p.agents.length) {
      L.push('');
      L.push('# 1. 에이전트 확인');
      for (const a of p.agents) {
        const A = AGENTS[a];
        L.push(`if ! have ${A.cli}; then`);
        L.push(`  printf "%s${A.name}(${A.cli} 명령)가 없습니다.%s\\n" "$Y" "$N"`);
        if (!p.agent) {
          const inst = A.node ? `if have npm; then ${A.install.sh}; else echo "  Node.js(npm)를 먼저 설치하세요: https://nodejs.org"; fi` : A.install.sh;
          L.push(`  if ask "공식 방법으로 지금 설치할까요? (${A.install.sh})"; then ${inst}; export PATH="$HOME/.local/bin:$HOME/.grok/bin:$PATH"; hash -r; fi`);
        }
        L.push('fi');
        L.push(`if have ${A.cli}; then ${OKV[a]}=1; echo "${A.name}: $(${A.cli} --version 2>/dev/null | head -1)"; else ${OKV[a]}=0; printf "%s${A.name} 없이 진행합니다. ${A.name} 플러그인·MCP 항목은 건너뜁니다.%s\\n" "$R" "$N"; fi`);
      }
      if (usesPlugin(p, 'claude')) {
        L.push(`ONESHOT=0; if [ "$CLAUDE_OK" = 1 ]; then v="$(claude --version 2>/dev/null | grep -oE '[0-9]+\\.[0-9]+\\.[0-9]+' | head -1)"; [ -n "$v" ] && [ "$(printf '%s\\n' ${ONESHOT_MIN} "$v" | sort -V | head -1)" = ${ONESHOT_MIN} ] && ONESHOT=1; fi`);
        L.push('plugin() { [ "$CLAUDE_OK" = 1 ] || return 1; if [ "$2" != "' + CAT.OFFICIAL + '" ] && [ "$ONESHOT" = 1 ]; then claude plugin install "$1" --marketplace "$2" --scope "$SCOPE"; else claude plugin marketplace add "$2" >/dev/null 2>&1; claude plugin install "$3" --scope "$SCOPE"; fi; }');
      }
      if (has(p, 'claude')) L.push('mcp() { [ "$CLAUDE_OK" = 1 ] || return 1; local n="$1"; shift; if claude mcp get "$n" >/dev/null 2>&1; then echo "  이미 등록됨: $n"; return 0; fi; claude mcp add --scope "$SCOPE" "$n" "$@"; }');
      if (usesOfficial(p, CAT)) L.push(`[ "$CLAUDE_OK" = 1 ] && claude plugin marketplace add ${CAT.OFFICIAL} >/dev/null 2>&1 || true`);
      if (has(p, 'codex')) {
        L.push('# Codex 는 Claude 플러그인 마켓플레이스(.claude-plugin)를 그대로 읽습니다. 플러그인·MCP는 사용자 범위(~/.codex)에 들어갑니다');
        L.push('codex_plugin() { [ "$CODEX_OK" = 1 ] || return 1; codex plugin marketplace add "$1" >/dev/null 2>&1; codex plugin add "$2"; }');
        L.push('codex_mcp() { [ "$CODEX_OK" = 1 ] || return 1; local n="$1"; shift; if codex mcp get "$n" >/dev/null 2>&1; then echo "  이미 등록됨: $n"; return 0; fi; codex mcp add "$n" "$@"; }');
      }
      if (has(p, 'gemini')) {
        L.push('gemini_mcp() { [ "$GEMINI_OK" = 1 ] || return 1; local n="$1"; shift; if gemini mcp list 2>&1 | grep -qF " $n: "; then echo "  이미 등록됨: $n"; return 0; fi; gemini mcp add -s "$SCOPE" "$n" "$@"; }');
        L.push('gemini_ext() { [ "$GEMINI_OK" = 1 ] || return 1; local out rc; out="$(gemini extensions install "$1" --consent 2>&1)"; rc=$?; printf "%s\\n" "$out" | tail -2; [ $rc = 0 ] || printf "%s" "$out" | grep -q "already installed"; }');
      }
      if (has(p, 'grok')) {
        L.push('# Grok Build 는 Claude 플러그인 형식(.claude-plugin)도 읽습니다');
        L.push('grok_plugin() { [ "$GROK_OK" = 1 ] || return 1; grok plugin marketplace add "$1" >/dev/null 2>&1; grok plugin install "$2" --trust || return 1; grok plugin enable "$2" >/dev/null 2>&1 || true; }');
        L.push(`grok_mcp() { [ "$GROK_OK" = 1 ] || return 1; local n="$1"; shift; if grok mcp list 2>&1 | grep -qw -- "$n"; then echo "  이미 등록됨: $n"; return 0; fi; grok mcp add${p.scope === 'project' ? ' --scope project' : ''} "$n" "$@"; }`);
      }
    }
    L.push('');
    L.push('# 2. 선택한 항목 설치');
    const tag = (a) => (p.agents.length > 1 || a !== 'claude' ? ` (${AGENTS[a].name})` : '');
    const gate = (a, line) => `  if [ "$${OKV[a]}" = 1 ]; then ${line.trim()}; else skip ${shq(AGENTS[a].name + ' 항목')} ${shq(AGENTS[a].name + ' 없음')}; fi`;
    for (const x of p.items) {
      const it = x.it;
      if (!x.steps.length) continue;
      L.push(`# ${String(it.no).padStart(2, '0')} ${it.name}`);
      L.push(`if need ${x.needs.join(' ')}; then`);
      for (const s of x.steps) {
        const mname = it.name.replace(/ MCP$/, '') + ' MCP 연결';
        if (s.op === 'plugin') {
          const lb = shq(it.name + ' 플러그인' + tag(s.agent));
          if (s.agent === 'claude') L.push(`  step ${lb} plugin ${shq(s.name)} ${shq(s.src)} ${shq(s.id)}`);
          else if (s.agent === 'codex') L.push(gate('codex', `step ${lb} codex_plugin ${shq(s.src)} ${shq(s.id)}`));
          else if (s.agent === 'grok') L.push(gate('grok', `step ${lb} grok_plugin ${shq(s.src)} ${shq(s.name)}`));
        } else if (s.op === 'gext') L.push(gate('gemini', `step ${shq(it.name + ' 확장' + tag('gemini'))} gemini_ext ${shq(s.url)}`));
        else if (s.op === 'mcp') {
          const lb = shq(mname + tag(s.agent)), c = s.cmd.map(shq).join(' ');
          if (s.agent === 'claude') L.push(`  step ${lb} mcp ${shq(s.name)} -- ${c}`);
          else if (s.agent === 'codex') L.push(gate('codex', `step ${lb} codex_mcp ${shq(s.name)} -- ${c}`));
          else if (s.agent === 'gemini') L.push(gate('gemini', `step ${lb} gemini_mcp ${shq(s.name)} ${c}`));
          else if (s.agent === 'grok') L.push(gate('grok', `step ${lb} grok_mcp ${shq(s.name)} -- ${c}`));
        } else if (s.op === 'mcphttp') {
          const lb = shq(mname + tag(s.agent)), u = shq(s.url);
          if (s.agent === 'claude') L.push(`  step ${lb} mcp ${shq(s.name)} --transport http ${u}`);
          else if (s.agent === 'codex') L.push(gate('codex', `step ${lb} codex_mcp ${shq(s.name)} --url ${u}`));
          else if (s.agent === 'gemini') L.push(gate('gemini', `step ${lb} gemini_mcp ${shq(s.name)} -t http ${u}`));
          else if (s.agent === 'grok') L.push(gate('grok', `step ${lb} grok_mcp ${shq(s.name)} --transport http ${u}`));
        } else if (s.op === 'skills') {
          const lb = it.name + (s.fromPlugin ? ' 스킬' + tag('gemini') : ' 스킬');
          L.push(`  step ${shq(lb)} run ${shq(`npx -y skills add ${s.args}${g ? ' -g' : ''} ${skillFlags(s.agents)} -y`)}`);
        } else if (s.op === 'clone') {
          const dests = s.dests.map((d) => (g ? `$HOME/${d}` : `$PWD/${d}`));
          L.push(`  step ${shq(it.name + ' 내려받아 복사')} run ${shq(`t="$(mktemp -d)" && git clone --depth 1 ${s.repo} "$t/r"${dests.map((d) => ` && mkdir -p "${d}" && cp -R "$t/r/${s.from}/"${s.match} "${d}/"`).join('')}`)}`);
        } else if (s.op === 'run') L.push(`  step ${shq(s.label)} run ${shq(s.sh)}`);
      }
      L.push(`else skip ${shq(it.name)} "$MISSING 필요"; fi`);
    }
    const dm = p.items.filter((x) => x.dMcp);
    if (dm.length) {
      L.push('');
      L.push('# 3. Claude Desktop 채팅 앱에 MCP 추가 (기존 설정은 .bak 으로 백업)');
      if (p.os === 'wsl') {
        L.push('# WSL 안에 설치한 MCP를 Windows 쪽 Desktop 설정에 wsl.exe 로 감싸 넣습니다');
        L.push('winenv() { cmd.exe /c "echo %$1%" 2>/dev/null | tr -d \'\\r\'; }');
        L.push('CFGS=(); if have cmd.exe && have wslpath; then WA="$(wslpath "$(winenv APPDATA)" 2>/dev/null)"; WL="$(wslpath "$(winenv LOCALAPPDATA)" 2>/dev/null)"; [ -n "$WA" ] && CFGS+=("$WA/Claude/claude_desktop_config.json"); for d in "$WL"/Packages/Claude_*; do [ -d "$d" ] && CFGS+=("$d/LocalCache/Roaming/Claude/claude_desktop_config.json"); done; fi');
        L.push('export WRAP=wsl WSL_TOOLPATH="$(for t in npx uvx node; do command -v $t >/dev/null 2>&1 && dirname "$(command -v $t)"; done | sort -u | paste -sd: -):$HOME/.local/bin"');
      } else {
        L.push('CFGS=("$HOME/Library/Application Support/Claude/claude_desktop_config.json")');
      }
      const servers = {};
      dm.forEach((x) => { servers[deskName(x)] = { command: x.dMcp.command, args: x.dMcp.args }; });
      L.push(`SERVERS=${shq(JSON.stringify(servers))}`);
      L.push('MERGE_JS="$(mktemp)"');
      L.push("cat > \"$MERGE_JS\" <<'MERGE_JS_EOF'");
      L.push('const fs = require("fs"), f = process.env.CFG;');
      L.push('let c = {};');
      L.push('try { c = JSON.parse(fs.readFileSync(f, "utf8") || "{}"); } catch (e) { if (fs.existsSync(f)) throw e; }');
      L.push('const s = JSON.parse(process.env.SERVERS);');
      L.push('if (process.env.WRAP === "wsl") {');
      L.push('  const q = (a) => "\'" + String(a).replace(/\'/g, "\'\\\\\'\'") + "\'";');
      L.push('  const d = process.env.WSL_DISTRO_NAME;');
      L.push('  for (const k of Object.keys(s)) {');
      L.push('    const m = s[k];');
      L.push('    s[k] = { command: "wsl.exe", args: [...(d ? ["-d", d] : []), "--", "bash", "-lc", "export PATH=" + q(process.env.WSL_TOOLPATH) + ":\\"$PATH\\"; exec " + [m.command, ...m.args].map(q).join(" ")] };');
      L.push('  }');
      L.push('}');
      L.push('c.mcpServers = Object.assign(c.mcpServers || {}, s);');
      L.push('fs.writeFileSync(f, JSON.stringify(c, null, 2));');
      L.push('console.log("  저장: " + f);');
      L.push('MERGE_JS_EOF');
      L.push('desktop_merge() { [ ${#CFGS[@]} -gt 0 ] || { echo "  Claude Desktop 설정 위치를 찾지 못했습니다"; return 1; }; local f; for f in "${CFGS[@]}"; do mkdir -p "$(dirname "$f")" && { [ ! -f "$f" ] || cp "$f" "$f.bak"; } && CFG="$f" SERVERS="$SERVERS" node "$MERGE_JS" || return 1; done; }');
      L.push('if have node; then step "Claude Desktop MCP 설정" desktop_merge; else skip "Claude Desktop MCP 설정" "Node.js 필요"; fi');
    }
    if (p.skillZip) {
      L.push('');
      L.push('# 3-1. Desktop 채팅에 올릴 스킬 zip 만들기');
      L.push(`SK_DIR=${g ? '"$HOME/.claude/skills"' : '"$PWD/.claude/skills"'}`);
      if (p.os === 'wsl') L.push(`DESK="$(wslpath "$(powershell.exe -NoProfile -Command '[Environment]::GetFolderPath("Desktop")' 2>/dev/null | tr -d '\\r')" 2>/dev/null)"; [ -d "$DESK" ] || DESK="$HOME"; ZIP_OUT="$DESK/${SKILL_DIR}"`);
      else L.push(`ZIP_OUT="$HOME/Desktop/${SKILL_DIR}"`);
      L.push('skill_zips() { [ -d "$SK_DIR" ] || return 1; mkdir -p "$ZIP_OUT" || return 1; local d n=0; for d in "$SK_DIR"/*/; do d="${d%/}"; [ -f "$d/SKILL.md" ] || continue; if have python3; then python3 -c \'import shutil,sys,os; shutil.make_archive(os.path.join(sys.argv[2], os.path.basename(sys.argv[1])), "zip", os.path.dirname(sys.argv[1]), os.path.basename(sys.argv[1]))\' "$d" "$ZIP_OUT" || return 1; elif have zip; then (cd "$SK_DIR" && zip -qr "$ZIP_OUT/$(basename "$d").zip" "$(basename "$d")") || return 1; else echo "  python3 나 zip 이 필요합니다"; return 1; fi; n=$((n+1)); done; echo "  $n 개 저장: $ZIP_OUT"; }');
      L.push('step "Desktop 채팅용 스킬 zip" skill_zips');
    }
    L.push('');
    L.push('# 4. 결과');
    L.push('printf "\\n%s== 결과 ==%s\\n" "$B" "$N"');
    L.push('for x in "${OK[@]+"${OK[@]}"}"; do printf "%s  완료%s  %s\\n" "$G" "$N" "$x"; done');
    L.push('for x in "${FAIL[@]+"${FAIL[@]}"}"; do printf "%s  실패%s  %s\\n" "$R" "$N" "$x"; done');
    L.push('for x in "${SKIP[@]+"${SKIP[@]}"}"; do printf "%s  건너뜀%s %s\\n" "$Y" "$N" "$x"; done');
    L.push(...afterLinesSh(p));
    L.push('[ ${#FAIL[@]} -eq 0 ]');
    return L.join('\n') + '\n';
  }

  function afterLines(p) {
    const out = [];
    p.agents.forEach((a) => out.push(AGENTS[a].reload.replace('{name}', AGENTS[a].name)));
    if (p.desktop) out.push('Claude Desktop 앱을 완전히 종료한 뒤 다시 여세요 (트레이/메뉴 막대에서 종료).');
    out.push(...p.notes);
    p.skipped.forEach((s) => out.push(`${s.name}: ${s.why}`));
    return out;
  }
  function afterLinesSh(p) {
    const a = afterLines(p);
    if (!a.length) return [];
    return ['printf "\\n%s다음에 할 일%s\\n" "$B" "$N"', ...a.map((t) => `printf '  - %s\\n' ${shq(t)}`)];
  }

  /* ---------- PowerShell (Windows) ---------- */
  function ps(p, CAT, stamp) {
    const L = [];
    const g = p.scope === 'user';
    L.push(`# AI 에이전트 원클릭 세팅 · ${stamp} · windows · 범위 ${p.scope} · 대상 ${p.agents.join(',') || '없음'}${p.desktop ? ' + Claude Desktop 채팅' : ''}`);
    L.push('# 이 파일은 설치 도우미 화면에서 만든 것입니다. 실행 전에 내용을 훑어보세요.');
    L.push('try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}');
    L.push("$ErrorActionPreference = 'Continue'");
    L.push(`$Scope = '${p.scope}'`);
    L.push('$Ok = New-Object System.Collections.ArrayList; $Fail = New-Object System.Collections.ArrayList; $Skip = New-Object System.Collections.ArrayList');
    L.push('$script:Missing = ""');
    L.push('function Have($n) { [bool](Get-Command $n -ErrorAction SilentlyContinue) }');
    L.push('function Step($label, [scriptblock]$sb) {');
    L.push('  Write-Host "`n> $label" -ForegroundColor Cyan');
    L.push('  $global:LASTEXITCODE = 0');
    L.push('  try { & $sb; if ($LASTEXITCODE -ne 0) { throw "종료 코드 $LASTEXITCODE" }; [void]$Ok.Add($label) }');
    L.push('  catch { Write-Host "  실패: $label ($_)" -ForegroundColor Red; [void]$Fail.Add($label) }');
    L.push('}');
    L.push('function Skip($name, $why) { Write-Host "  건너뜀: $name ($why)" -ForegroundColor Yellow; [void]$Skip.Add("$name · $why") }');
    L.push('function Add-UserPath { $env:Path = "$env:USERPROFILE\\.local\\bin;" + [Environment]::GetEnvironmentVariable("Path","User") + ";" + [Environment]::GetEnvironmentVariable("Path","Machine") }');
    L.push('function Ensure-Uv { if (Have uv) { return $true }; Write-Host "uv 설치 중..."; powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"; Add-UserPath; return (Have uv) }');
    L.push('function Need([string[]]$tools) {');
    L.push('  foreach ($t in $tools) {');
    L.push('    switch ($t) {');
    L.push("      'node'   { if (-not ((Have node) -and (Have npx))) { $script:Missing = 'Node.js'; return $false } }");
    L.push("      'uv'     { if (-not (Ensure-Uv)) { $script:Missing = 'uv'; return $false } }");
    L.push("      'git'    { if (-not (Have git)) { $script:Missing = 'Git'; return $false } }");
    L.push("      'python' { if (-not ((Have python) -or (Have py))) { $script:Missing = 'Python 3'; return $false } }");
    L.push("      'docker' { if (-not (Have docker)) { $script:Missing = 'Docker'; return $false } }");
    L.push('    }');
    L.push('  }');
    L.push('  return $true');
    L.push('}');
    L.push('');
    L.push('Write-Host "== AI 에이전트 원클릭 세팅 ==" -ForegroundColor White');
    if (p.scope === 'project') L.push('Write-Host "프로젝트 범위로 설치합니다. 대상 폴더: $PWD"');
    const OKV = { claude: '$ClaudeOk', codex: '$CodexOk', gemini: '$GeminiOk', grok: '$GrokOk' };
    if (p.agents.length) {
      L.push('');
      L.push('# 1. 에이전트 확인');
      for (const a of p.agents) {
        const A = AGENTS[a];
        L.push(`if (-not (Have ${A.cli})) {`);
        L.push(`  Write-Host "${A.name}(${A.cli} 명령)가 없습니다." -ForegroundColor Yellow`);
        if (!p.agent) {
          L.push(`  $a = Read-Host ${psq(`공식 방법으로 지금 설치할까요? (${A.install.ps}) [y/N]`)}`);
          const inst = A.node ? `if (Have npm) { ${A.install.ps} } else { Write-Host '  Node.js(npm)를 먼저 설치하세요: https://nodejs.org' }` : A.install.ps;
          L.push(`  if ($a -match '^[Yy]') { ${inst}; Add-UserPath }`);
        }
        L.push('}');
        L.push(`${OKV[a]} = Have ${A.cli}`);
        L.push(`if (${OKV[a]}) { Write-Host ("${A.name}: " + (${A.cli} --version | Select-Object -First 1)) } else { Write-Host "${A.name} 없이 진행합니다. ${A.name} 플러그인·MCP 항목은 건너뜁니다." -ForegroundColor Red }`);
      }
      if (usesPlugin(p, 'claude')) {
        L.push('$OneShot = $false');
        L.push(`if ($ClaudeOk) { $m = [regex]::Match((claude --version | Out-String), '\\d+\\.\\d+\\.\\d+'); if ($m.Success -and ([version]$m.Value -ge [version]'${ONESHOT_MIN}')) { $OneShot = $true } }`);
        L.push('function Plugin($name, $src, $id) {');
        L.push('  if (-not $ClaudeOk) { throw "Claude Code 없음" }');
        L.push(`  if ($src -ne '${CAT.OFFICIAL}' -and $OneShot) { claude plugin install $name --marketplace $src --scope $Scope }`);
        L.push('  else { claude plugin marketplace add $src *> $null; claude plugin install $id --scope $Scope }');
        L.push('}');
      }
      if (has(p, 'claude')) {
        L.push('function Mcp($name, [string[]]$rest) {');
        L.push('  if (-not $ClaudeOk) { throw "Claude Code 없음" }');
        L.push('  claude mcp get $name *> $null; if ($LASTEXITCODE -eq 0) { Write-Host "  이미 등록됨: $name"; return }');
        L.push('  $global:LASTEXITCODE = 0; claude mcp add --scope $Scope $name @rest');
        L.push('}');
      }
      if (usesOfficial(p, CAT)) L.push(`if ($ClaudeOk) { claude plugin marketplace add ${CAT.OFFICIAL} *> $null }`);
      if (has(p, 'codex')) {
        L.push('# Codex 는 Claude 플러그인 마켓플레이스(.claude-plugin)를 그대로 읽습니다. 플러그인·MCP는 사용자 범위(~/.codex)에 들어갑니다');
        L.push('function CodexPlugin($src, $sel) { if (-not $CodexOk) { throw "Codex 없음" }; codex plugin marketplace add $src *> $null; $global:LASTEXITCODE = 0; codex plugin add $sel }');
        L.push('function CodexMcp($name, [string[]]$rest) { if (-not $CodexOk) { throw "Codex 없음" }; codex mcp get $name *> $null; if ($LASTEXITCODE -eq 0) { Write-Host "  이미 등록됨: $name"; return }; $global:LASTEXITCODE = 0; codex mcp add $name @rest }');
      }
      if (has(p, 'gemini')) {
        L.push('function GeminiMcp($name, [string[]]$rest) { if (-not $GeminiOk) { throw "Gemini CLI 없음" }; $l = (gemini mcp list 2>&1 | Out-String); if ($l.Contains(" " + $name + ": ")) { Write-Host "  이미 등록됨: $name"; $global:LASTEXITCODE = 0; return }; $global:LASTEXITCODE = 0; gemini mcp add -s $Scope $name @rest }');
        L.push('function GeminiExt($url) { if (-not $GeminiOk) { throw "Gemini CLI 없음" }; $o = (gemini extensions install $url --consent 2>&1 | Out-String); Write-Host $o.Trim(); if ($LASTEXITCODE -ne 0 -and $o -match "already installed") { $global:LASTEXITCODE = 0 } }');
      }
      if (has(p, 'grok')) {
        L.push('# Grok Build 는 Claude 플러그인 형식(.claude-plugin)도 읽습니다');
        L.push('function GrokPlugin($src, $name) { if (-not $GrokOk) { throw "Grok Build 없음" }; grok plugin marketplace add $src *> $null; $global:LASTEXITCODE = 0; grok plugin install $name --trust; if ($LASTEXITCODE -eq 0) { grok plugin enable $name *> $null; $global:LASTEXITCODE = 0 } }');
        L.push(`function GrokMcp($name, [string[]]$rest) { if (-not $GrokOk) { throw "Grok Build 없음" }; $l = (grok mcp list 2>&1 | Out-String); if ($l -match ('\\b' + [regex]::Escape($name) + '\\b')) { Write-Host "  이미 등록됨: $name"; $global:LASTEXITCODE = 0; return }; $global:LASTEXITCODE = 0; grok mcp add${p.scope === 'project' ? ' --scope project' : ''} $name @rest }`);
      }
    }
    L.push('');
    L.push('# 2. 선택한 항목 설치');
    const tag = (a) => (p.agents.length > 1 || a !== 'claude' ? ` (${AGENTS[a].name})` : '');
    const gate = (a, line) => `  if (${OKV[a]}) { ${line.trim()} } else { Skip ${psq(AGENTS[a].name + ' 항목')} ${psq(AGENTS[a].name + ' 없음')} }`;
    const wcmd = (cmd) => (cmd[0] === 'npx' ? ['cmd', '/c', ...cmd] : cmd); // Windows에서 npx 기반 MCP는 cmd /c 로 감싸야 함
    for (const x of p.items) {
      const it = x.it;
      if (!x.steps.length) continue;
      L.push(`# ${String(it.no).padStart(2, '0')} ${it.name}`);
      const needList = x.needs.map((n) => `'${n}'`).join(',');
      L.push(needList ? `if (Need @(${needList})) {` : 'if ($true) {');
      for (const s of x.steps) {
        const mname = it.name.replace(/ MCP$/, '') + ' MCP 연결';
        if (s.op === 'plugin') {
          const lb = psq(it.name + ' 플러그인' + tag(s.agent));
          if (s.agent === 'claude') L.push(`  Step ${lb} { Plugin ${psq(s.name)} ${psq(s.src)} ${psq(s.id)} }`);
          else if (s.agent === 'codex') L.push(gate('codex', `Step ${lb} { CodexPlugin ${psq(s.src)} ${psq(s.id)} }`));
          else if (s.agent === 'grok') L.push(gate('grok', `Step ${lb} { GrokPlugin ${psq(s.src)} ${psq(s.name)} }`));
        } else if (s.op === 'gext') L.push(gate('gemini', `Step ${psq(it.name + ' 확장' + tag('gemini'))} { GeminiExt ${psq(s.url)} }`));
        else if (s.op === 'mcp') {
          const lb = psq(mname + tag(s.agent)), c = wcmd(s.cmd);
          if (s.agent === 'claude') L.push(`  Step ${lb} { Mcp ${psq(s.name)} @(${['--', ...c].map(psq).join(',')}) }`);
          else if (s.agent === 'codex') L.push(gate('codex', `Step ${lb} { CodexMcp ${psq(s.name)} @(${['--', ...c].map(psq).join(',')}) }`));
          else if (s.agent === 'gemini') L.push(gate('gemini', `Step ${lb} { GeminiMcp ${psq(s.name)} @(${c.map(psq).join(',')}) }`));
          else if (s.agent === 'grok') L.push(gate('grok', `Step ${lb} { GrokMcp ${psq(s.name)} @(${['--', ...c].map(psq).join(',')}) }`));
        } else if (s.op === 'mcphttp') {
          const lb = psq(mname + tag(s.agent)), u = psq(s.url);
          if (s.agent === 'claude') L.push(`  Step ${lb} { Mcp ${psq(s.name)} @('--transport','http',${u}) }`);
          else if (s.agent === 'codex') L.push(gate('codex', `Step ${lb} { CodexMcp ${psq(s.name)} @('--url',${u}) }`));
          else if (s.agent === 'gemini') L.push(gate('gemini', `Step ${lb} { GeminiMcp ${psq(s.name)} @('-t','http',${u}) }`));
          else if (s.agent === 'grok') L.push(gate('grok', `Step ${lb} { GrokMcp ${psq(s.name)} @('--transport','http',${u}) }`));
        } else if (s.op === 'skills') {
          const lb = it.name + (s.fromPlugin ? ' 스킬' + tag('gemini') : ' 스킬');
          L.push(`  Step ${psq(lb)} { npx -y skills add ${s.args}${g ? ' -g' : ''} ${skillFlags(s.agents)} -y }`);
        } else if (s.op === 'clone') {
          const dests = s.dests.map((d) => (g ? `"$env:USERPROFILE\\${d.replace(/\//g, '\\')}"` : `"$PWD\\${d.replace(/\//g, '\\')}"`));
          L.push(`  Step ${psq(it.name + ' 내려받아 복사')} { $t = Join-Path $env:TEMP ("cs-" + [guid]::NewGuid()); git clone --depth 1 ${s.repo} $t; if ($LASTEXITCODE -ne 0) { throw "git clone 실패" }; foreach ($d in @(${dests.join(',')})) { New-Item -ItemType Directory -Force -Path $d | Out-Null; Get-ChildItem -Directory (Join-Path $t '${s.from}') -Filter '${s.match}' | Copy-Item -Destination $d -Recurse -Force } }`);
        } else if (s.op === 'run') L.push(`  Step ${psq(s.label)} { ${s.ps} }`);
      }
      L.push(`} else { Skip ${psq(it.name)} "$($script:Missing) 필요" }`);
    }
    const dm = p.items.filter((x) => x.dMcp);
    if (dm.length) {
      L.push('');
      L.push('# 3. Claude Desktop 채팅 앱에 MCP 추가 (기존 설정은 .bak 으로 백업)');
      L.push('function Merge-DesktopConfig($path) {');
      L.push('  New-Item -ItemType Directory -Force -Path (Split-Path $path) | Out-Null');
      L.push('  $cfg = $null');
      L.push('  if (Test-Path $path) { Copy-Item $path "$path.bak" -Force; $raw = Get-Content $path -Raw; if ($raw -and $raw.Trim()) { $cfg = $raw | ConvertFrom-Json } }');
      L.push('  if (-not $cfg) { $cfg = New-Object PSObject }');
      L.push("  if (-not $cfg.PSObject.Properties['mcpServers']) { $cfg | Add-Member -NotePropertyName mcpServers -NotePropertyValue (New-Object PSObject) }");
      for (const x of dm) {
        const name = deskName(x);
        const m = x.dMcp;
        const command = m.command === 'npx' ? 'cmd' : m.command;
        const args = m.command === 'npx' ? ['/c', 'npx', ...m.args] : m.args;
        L.push(`  $cfg.mcpServers | Add-Member -Force -NotePropertyName ${psq(name)} -NotePropertyValue ([pscustomobject]@{ command = ${psq(command)}; args = @(${args.map(psq).join(',')}) })`);
      }
      L.push('  $json = $cfg | ConvertTo-Json -Depth 20');
      L.push('  [IO.File]::WriteAllText($path, $json, (New-Object Text.UTF8Encoding $false))');
      L.push('  Write-Host "  저장: $path"');
      L.push('}');
      L.push('$paths = @(Join-Path $env:APPDATA "Claude\\claude_desktop_config.json")');
      L.push('# Microsoft Store 판은 설정이 패키지 폴더에 있습니다');
      L.push('Get-ChildItem (Join-Path $env:LOCALAPPDATA "Packages") -Directory -Filter "Claude_*" -ErrorAction SilentlyContinue | ForEach-Object { $paths += (Join-Path $_.FullName "LocalCache\\Roaming\\Claude\\claude_desktop_config.json") }');
      const n = dm.some((x) => x.dMcp.command === 'npx') ? "'node'" : '';
      const u = dm.some((x) => x.dMcp.command === 'uvx') ? "'uv'" : '';
      const nl = [n, u].filter(Boolean).join(',');
      L.push(`if (Need @(${nl})) { Step "Claude Desktop MCP 설정" { foreach ($p in $paths) { Merge-DesktopConfig $p } } } else { Skip "Claude Desktop MCP 설정" "$($script:Missing) 필요" }`);
    }
    if (p.skillZip) {
      L.push('');
      L.push('# 3-1. Desktop 채팅에 올릴 스킬 zip 만들기');
      L.push(`$SkDir = ${g ? '"$env:USERPROFILE\\.claude\\skills"' : '"$PWD\\.claude\\skills"'}`);
      L.push(`$ZipOut = Join-Path ([Environment]::GetFolderPath('Desktop')) ${psq(SKILL_DIR)}`);
      L.push('Step "Desktop 채팅용 스킬 zip" { if (-not (Test-Path $SkDir)) { throw "스킬 폴더 없음" }; New-Item -ItemType Directory -Force -Path $ZipOut | Out-Null; $n = 0; Get-ChildItem $SkDir -Directory | Where-Object { Test-Path (Join-Path $_.FullName \'SKILL.md\') } | ForEach-Object { Compress-Archive -Path $_.FullName -DestinationPath (Join-Path $ZipOut ($_.Name + \'.zip\')) -Force; $n++ }; Write-Host "  $n 개 저장: $ZipOut" }');
    }
    L.push('');
    L.push('# 4. 결과');
    L.push('Write-Host "`n== 결과 ==" -ForegroundColor White');
    L.push('$Ok | ForEach-Object { Write-Host "  완료  $_" -ForegroundColor Green }');
    L.push('$Fail | ForEach-Object { Write-Host "  실패  $_" -ForegroundColor Red }');
    L.push('$Skip | ForEach-Object { Write-Host "  건너뜀 $_" -ForegroundColor Yellow }');
    const a = afterLines(p);
    if (a.length) {
      L.push('Write-Host "`n다음에 할 일" -ForegroundColor White');
      a.forEach((t) => L.push(`Write-Host ${psq('  - ' + t)}`));
    }
    if (!p.agent) L.push('Read-Host "`n엔터를 누르면 창을 닫습니다" | Out-Null');
    L.push('if ($Fail.Count -gt 0) { exit 1 }');
    return L.join('\r\n') + '\r\n';
  }

  function generate(opts, CAT, now) {
    const p = plan(opts, CAT);
    const d = now || new Date();
    const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (p.win) {
      const script = ps(p, CAT, stamp);
      const paste = "$f = Join-Path $env:TEMP 'agent-setup.ps1'\r\n@'\r\n" + script + "'@ | Set-Content -Path $f -Encoding UTF8\r\nSet-ExecutionPolicy -Scope Process Bypass -Force; & $f\r\n";
      return { shell: 'powershell', filename: 'agent-setup.ps1', script, paste, runHint: 'PowerShell 창에 붙여넣고 엔터', ...p };
    }
    const script = bash(p, CAT, stamp);
    const paste = `cat > "$HOME/agent-setup.sh" <<'AGENT_SETUP_EOF'\n${script}AGENT_SETUP_EOF\nbash "$HOME/agent-setup.sh"\n`;
    return { shell: 'bash', filename: 'agent-setup.sh', script, paste, runHint: '터미널에 붙여넣고 엔터', ...p };
  }

  const API = { generate, plan, AGENTS };
  if (typeof module === 'object' && module.exports) module.exports = API;
  else root.ClaudeSetupGen = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
