const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const C = require('../catalog.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'guide.html'), 'utf8');

test('안내 페이지는 catalog.js 를 읽고 항목을 직접 적지 않는다', () => {
  assert.match(html, /<script src="catalog\.js"><\/script>/);
  for (const it of C.ITEMS) assert.ok(!html.includes(it.what), `${it.id} 설명이 guide.html 에 직접 들어 있음`);
});

test('안내 페이지가 보여 주는 필드가 모든 항목에 있다', () => {
  for (const it of C.ITEMS) {
    for (const k of ['id', 'name', 'cat', 'line', 'what', 'type']) assert.ok(it[k], `${it.id}: ${k} 없음`);
  }
  assert.ok(C.STANDARD && C.STANDARD.tiers && C.STANDARD.tiers.core);
});

test('설치 화면에서 안내 페이지로 가는 링크가 있다', () => {
  const index = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(index, /href="guide\.html"/);
  assert.match(html, /href="index\.html"/);
});

test('채팅 앱 커넥터 안내: connector 주소는 https 이고 안내 섹션이 있다', () => {
  assert.match(html, /id="apps"/);
  const conns = C.ITEMS.filter((i) => i.connector);
  assert.ok(conns.length > 0);
  for (const it of conns) assert.match(it.connector, /^https:\/\//, it.id);
  for (const it of C.ITEMS) assert.ok(!('desktop' in it), `${it.id}: desktop 필드는 없어짐 (connector 사용)`);
});

test('두 화면의 세팅 도구 붙이기 명령이 같고 README 와도 맞다', () => {
  const index = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const readme = fs.readFileSync(path.join(__dirname, '..', '..', 'README.md'), 'utf8');
  const cmds = (s) => [...s.matchAll(/cmd: '([^']+)'/g)].map((m) => m[1]);
  assert.strictEqual(cmds(index).length, 4);
  assert.deepStrictEqual(cmds(guide()), cmds(index));
  for (const c of cmds(index)) for (const part of c.split('; ')) assert.ok(readme.includes(part), `README 에 없음: ${part}`);
});

test('처음 화면은 두 방법(맡기기·직접 고르기)과 에이전트용 안내를 정적 HTML 로 보여 준다', () => {
  const index = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(index, /AGENTS\.md 를 읽고 이 프로젝트에 맞게 세팅해줘/);
  assert.match(index, /class="forai"[^]*AGENTS\.md[^]*items\.json/);
  assert.match(index, /id="step1"/);
  // 안내 페이지의 요청 문장도 주소를 담아 세팅 도구 없이 통함
  assert.match(guide(), /const askFor = \(it\) => `\$\{ADDR\}/);
});

function guide() { return html; }
