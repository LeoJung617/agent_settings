// 주간 점검(installer/watch/scan.js): 가짜 GitHub 응답으로 관문·건강 점검·묶음 점검·이슈 본문 확인
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { scan, scoreRepo, renderIssue, parseRepo, installLines, growth28, droppingWeeks, repoLinks } = require('../watch/scan.js');

const NOW = new Date('2026-12-20T00:00:00Z');
const ago = (d) => new Date(NOW - d * 86400000).toISOString();
const SOURCES = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'watch', 'sources.json'), 'utf8'));
const CHECKS = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'catalog', 'meta.json'), 'utf8')).health.checks;
const RULES = require('../yaml-lite.js').parse(fs.readFileSync(path.join(__dirname, '..', 'catalog', 'rules.yaml'), 'utf8'));

const repo = (full, o = {}) => ({ full_name: full, name: full.split('/')[1], html_url: `https://github.com/${full}`, stargazers_count: 1000,
  created_at: ago(200), pushed_at: ago(2), archived: false, fork: false, license: { spdx_id: 'MIT' }, description: 'tool', topics: [], ...o });

const ITEMS = [
  { no: 1, id: 'alpha', name: 'Alpha', repo: 'https://github.com/acme/alpha', profiles: ['dev'], steps: [{ op: 'plugin', name: 'alpha', src: 'acme/alpha', id: 'alpha@acme' }] },
  { no: 2, id: 'beta', name: 'Beta', repo: 'https://github.com/acme/beta', profiles: ['research'], steps: [{ op: 'skills', args: 'acme/beta' }] },
  { no: 3, id: 'setup', name: 'Setup', repo: 'https://github.com/anthropics/claude-plugins-official/tree/main/plugins/setup', profiles: [],
    steps: [{ op: 'plugin', name: 'setup', src: 'anthropics/claude-plugins-official', id: 'setup@claude-plugins-official' }] },
  { no: 4, id: 'web', name: 'Web Only', repo: 'https://example.com/mcp', profiles: [], steps: [] },
];

// 가짜 GitHub. world 를 바꿔 가며 주마다 돌립니다.
function fakeApi(world) {
  return async (p) => {
    if (p.startsWith('/search/repositories')) return world.searchFails ? { status: 500, body: null } : { status: 200, body: { items: world.search } };
    let m;
    if ((m = /^\/repos\/([^/]+\/[^/]+)\/readme(?:\/(.+))?$/.exec(p))) {
      const k = m[2] ? `${m[1]}/${m[2]}` : m[1];
      return k in world.readme ? { status: 200, body: world.readme[k] } : { status: 404, body: null };
    }
    if (/contents\/\.claude-plugin\/marketplace\.json$/.test(p)) return { status: 200, body: JSON.stringify({ plugins: world.official.map((name) => ({ name })) }) };
    if ((m = /^\/repos\/([^/]+\/[^/]+)$/.exec(p))) return world.repos[m[1]] ? { status: 200, body: world.repos[m[1]] } : { status: 404, body: null };
    if (/\/issues\?/.test(p)) return { status: 200, body: [{ title: '후보: cool', html_url: 'https://github.com/x/y/issues/1' }] };
    return { status: 404, body: null };
  };
}

function baseWorld() {
  return {
    search: [
      repo('hot/tool', { stargazers_count: 5000, topics: ['claude-code', 'seo'], description: 'SEO helper' }),
      repo('acme/alpha'), // 이미 목록에 있음 → 후보 아님
      repo('noinstall/tool', { stargazers_count: 4000 }), // README 에 설치 명령 없음
      repo('small/tool', { stargazers_count: 120 }), // 별 적음
      repo('old/tool', { stargazers_count: 9000, pushed_at: ago(90) }), // 오래 커밋 없음
      repo('nolic/tool', { stargazers_count: 9000, license: null }),
      repo('x/awesome-things', { stargazers_count: 9000 }), // 이름 제외
      repo('q/one', { topics: ['quantum'] }), repo('q/two', { topics: ['quantum'] }), repo('q/three', { topics: ['quantum', 'rust'] }),
    ],
    readme: {
      'hot/tool': 'Install:\n\n```\n/plugin marketplace add hot/tool\n```',
      'noinstall/tool': 'Just a library.',
      'q/one': 'npx skills add q/one', 'q/two': 'npx skills add q/two', 'q/three': 'npx skills add q/three',
      'acme/alpha': '/plugin install alpha@acme', 'acme/beta': 'npx skills add acme/beta',
      'anthropics/claude-plugins-official/plugins/setup': '/plugin install setup@claude-plugins-official',
      'hesreallyhim/awesome-claude-code': '- [Alpha](https://github.com/acme/alpha)', 'ComposioHQ/awesome-claude-skills': '',
    },
    repos: { 'acme/alpha': repo('acme/alpha'), 'acme/beta': repo('acme/beta'), 'anthropics/claude-plugins-official': repo('anthropics/claude-plugins-official') },
    official: ['setup', 'other'],
  };
}

test('저장소 주소 읽기', () => {
  assert.deepStrictEqual(parseRepo('https://github.com/obra/superpowers'), { full: 'obra/superpowers', dir: '' });
  assert.deepStrictEqual(parseRepo('https://github.com/a/b/tree/main/plugins/x'), { full: 'a/b', dir: 'plugins/x' });
  assert.strictEqual(parseRepo('https://higgsfield.ai/mcp'), null);
});

test('README 에서 설치 줄만 고름', () => {
  const lines = installLines('# Tool\n\n$ npx skills add a/b\nSome text\nclaude mcp add x -- uvx x\n/plugin marketplace add a/b');
  assert.deepStrictEqual(lines, ['/plugin marketplace add a/b', 'claude mcp add x -- uvx x', 'npx skills add a/b']);
  assert.deepStrictEqual(installLines('no commands here'), []);
  assert.deepStrictEqual(repoLinks('see https://github.com/A/B and github.com/a/b.git and https://github.com/me/list', 'me/list'), ['a/b']);
});

test('별 증가: 4주 전 기록, 새 저장소, 짧은 기록 환산', () => {
  assert.strictEqual(growth28([['2026-11-22', 100]], 500, ago(300), NOW), 400);
  assert.strictEqual(growth28([], 800, ago(10), NOW), 800);
  assert.strictEqual(growth28([['2026-12-13', 100]], 200, ago(300), NOW), 400);
  assert.strictEqual(growth28([], 800, ago(300), NOW), null);
  assert.ok(droppingWeeks([['a', 5], ['b', 4], ['c', 3], ['d', 2], ['e', 1]], 4));
  assert.ok(!droppingWeeks([['a', 5], ['b', 6], ['c', 3], ['d', 2], ['e', 1]], 4));
});

test('첫 주: 관문을 넘은 것만 새 후보, 목록에 있는 것·설치 명령 없는 것은 빠짐', async () => {
  const { report } = await scan({ sources: SOURCES, items: ITEMS, rules: RULES, prev: null, now: NOW, api: fakeApi(baseWorld()), repoSlug: 'me/kit' });
  const names = report.fresh.map((c) => c.full).sort();
  assert.deepStrictEqual(names, ['hot/tool', 'q/one', 'q/three', 'q/two']);
  assert.deepStrictEqual(report.review, []);
  assert.ok(report.first);
  assert.deepStrictEqual(report.nonGithub, ['Web Only']);
  assert.strictEqual(report.submissions.length, 1);
  assert.deepStrictEqual(report.fresh.find((c) => c.full === 'hot/tool').groups, ['marketing']);
});

test('둘째 주: 2주 연속은 검토 후보, 목록 항목 문제·설치 안내 변화·공식 마켓·awesome 변화를 찾음', async () => {
  const w = baseWorld();
  const first = await scan({ sources: SOURCES, items: ITEMS, rules: RULES, prev: null, now: new Date(NOW - 7 * 86400000), api: fakeApi(w) });
  w.repos['acme/alpha'] = repo('acme/alpha', { archived: true });
  delete w.repos['acme/beta'];
  w.readme['anthropics/claude-plugins-official/plugins/setup'] = '/plugin install setup-v2@claude-plugins-official';
  w.official = ['other', 'alpha', 'brand-new'];
  w.readme['hesreallyhim/awesome-claude-code'] += '\n- [New](https://github.com/new/thing)';
  const { report, snapshot } = await scan({ sources: SOURCES, items: ITEMS, rules: RULES, prev: JSON.parse(JSON.stringify(first.snapshot)), now: NOW, api: fakeApi(w) });

  assert.deepStrictEqual(report.review.map((c) => c.full).sort(), ['hot/tool', 'q/one', 'q/three', 'q/two']);
  const h = report.health.map((x) => `${x.names}: ${x.reasons.join(', ')}`).join('\n');
  assert.match(h, /Alpha: 개발 종료\(archived\)/);
  assert.match(h, /Beta: 저장소가 없음\(404\)/);
  assert.match(h, /Setup: 공식 마켓에 setup 이\(가\) 없음/);
  assert.match(h, /Alpha: 공식 마켓에도 alpha/);
  assert.deepStrictEqual(report.readmeChanged.map((x) => x.names), ['Setup']);
  assert.deepStrictEqual(report.officialDiff, { added: ['alpha', 'brand-new'], removed: ['setup'] });
  assert.deepStrictEqual(report.awesomeNew.map((a) => a.full), ['new/thing']);
  assert.strictEqual(snapshot.repos['hot/tool'].stars.length, 2);

  // 묶음 점검: 어느 묶음에도 안 맞는 후보 셋이 같은 토픽 → 새 묶음 후보, 정리 후보가 걸린 묶음
  assert.deepStrictEqual(report.groups.newGroups, [{ topic: 'quantum', repos: ['q/one', 'q/two', 'q/three'] }]);
  assert.ok(report.groups.affected.some((a) => a.name === 'Alpha' && a.where.includes('묶음 웹·앱 개발')));
  const sizes = Object.fromEntries(report.groups.sizes.map((s) => [s.id, s]));
  assert.strictEqual(sizes.dev.n, 1);
  assert.strictEqual(sizes.dev.note, '얇음');

  const md = renderIssue(report);
  for (const sec of ['## 검토 후보', '## 새로 걸린 후보', '## 지금 목록 정리 후보', '## 설치 안내가 바뀐 항목', '## 추천 묶음 점검', '## 공식 마켓플레이스 변화', '## awesome 목록', '## 열린 후보 제보']) assert.ok(md.includes(sec), sec);
  assert.match(md, /- \[ \] \[hot\/tool\]\(https:\/\/github.com\/hot\/tool\) ★5,000/);
  assert.match(md, /묶음: 마케팅·SNS/);
  assert.match(md, /- \[ \] `quantum` 3개/);
});

test('검색이 전부 실패하면 broken (워크플로가 빈 이슈를 올리지 않음)', async () => {
  const w = baseWorld();
  w.searchFails = true;
  const { report } = await scan({ sources: SOURCES, items: ITEMS, rules: RULES, prev: null, now: NOW, api: fakeApi(w) });
  assert.ok(report.broken);
  assert.ok(report.errors.some((e) => e.startsWith('검색 실패')));
});

test('sources.json 과 워크플로가 서로 맞음', () => {
  for (const q of SOURCES.queries) assert.ok(!/\{(?!pushed\}|created\})/.test(q), `모르는 자리표시: ${q}`);
  for (const k of ['minStars', 'minGrowth28d', 'maxDaysSincePush', 'createdWithinDays', 'weeksForReview', 'maxReadmeChecks', 'maxListed']) assert.strictEqual(typeof SOURCES.gate[k], 'number', k);
  for (const k of ['minItems', 'maxItems', 'newGroupMin']) assert.strictEqual(typeof SOURCES.groups[k], 'number', k);
  const wf = fs.readFileSync(path.join(__dirname, '..', '..', '.github', 'workflows', 'watch.yml'), 'utf8');
  assert.match(wf, /node installer\/watch\/scan\.js --prev \.watch\/snapshot\.json --out \.watch\/snapshot\.json --issue issue\.md --health \.watch\/health\.json/);
  assert.match(wf, /git add snapshot\.json health\.json/);
  const pages = fs.readFileSync(path.join(__dirname, '..', '..', '.github', 'workflows', 'pages.yml'), 'utf8');
  assert.match(pages, /workflows: \[watch\]/, '주간 점검 뒤 화면을 다시 배포');
  assert.match(pages, /watch-data[^]*health\.json/, '건강 점수를 화면 옆에 둠');
  assert.match(wf, /watch-data/);
});

test('건강 점수: 기준마다 1점, 기준 숫자는 meta.json health 에서', () => {
  const issue = (d, o = {}) => ({ created_at: ago(d), state: 'open', comments: 0, ...o });
  const good = scoreRepo(repo('a/b', { stargazers_count: 800 }), [issue(3, { comments: 2 }), issue(5, { state: 'closed' }), issue(200), { ...issue(1), pull_request: {} }], CHECKS, NOW);
  assert.strictEqual(good.score, 5);
  assert.strictEqual(good.of, 5);
  assert.deepStrictEqual([good.facts.issuesNew, good.facts.issuesAnswered], [2, 2]); // 90일 넘은 이슈·PR 은 세지 않음

  const bad = scoreRepo(repo('a/b', { archived: true, pushed_at: ago(120), stargazers_count: 499, license: null }), [issue(3), issue(4), issue(5, { comments: 1 })], CHECKS, NOW);
  assert.strictEqual(bad.score, 0);
  assert.deepStrictEqual(bad.pass, { alive: false, recent: false, stars: false, issues: false, license: false });

  assert.strictEqual(scoreRepo(repo('a/b'), [], CHECKS, NOW).pass.issues, true, '새 이슈가 없으면 통과');
  assert.strictEqual(scoreRepo(repo('a/b'), [issue(1), issue(2, { comments: 1 })], CHECKS, NOW).pass.issues, true, '절반이면 통과');
  assert.strictEqual(scoreRepo(repo('a/b'), 'off', CHECKS, NOW).pass.issues, false, '이슈 기능이 꺼져 있으면 미통과');
  assert.strictEqual(scoreRepo(repo('a/b'), null, CHECKS, NOW).pass.issues, false, '조회 실패면 미통과');
  assert.deepStrictEqual(scoreRepo(null, [], CHECKS, NOW), { score: 0, of: 5, pass: { alive: false, recent: false, stars: false, issues: false, license: false }, facts: { missing: true } });
});

test('점검 결과에 항목별 건강 점수가 나옴 (GitHub 밖 항목은 없음, 같은 저장소 항목은 같은 점수)', async () => {
  const w = baseWorld();
  w.repos['acme/beta'] = repo('acme/beta', { stargazers_count: 10 });
  const { health } = await scan({ sources: SOURCES, items: ITEMS, rules: RULES, healthChecks: CHECKS, prev: null, now: NOW, api: fakeApi(w) });
  assert.deepStrictEqual(health.checks, ['alive', 'recent', 'stars', 'issues', 'license']);
  assert.deepStrictEqual(Object.keys(health.items).sort(), ['alpha', 'beta', 'setup']);
  assert.strictEqual(health.items.alpha.score, 5);
  assert.strictEqual(health.items.beta.score, 4);
  assert.strictEqual(health.items.beta.pass.stars, false);
  assert.strictEqual(health.items.setup.repo, 'anthropics/claude-plugins-official');
});
