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
