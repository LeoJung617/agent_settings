'use strict';
/*
 * 무닌 기준 파일(standards/*.yaml)을 읽는 작은 YAML 해석기. 외부 패키지 없이 돌게 하려고 둡니다.
 * 지원: 들여쓰기 맵, "- " 목록(값 또는 맵), [a, b] 한 줄 목록, {a: b} 한 줄 맵, 따옴표 문자열, 숫자·true/false/null, # 주석.
 * 모르는 문법(|, >, &앵커, *별칭, 여러 문서)을 만나면 조용히 넘어가지 않고 오류를 냅니다.
 */

function stripComment(line) {
  let q = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '\\' && q === '"') i++; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'") q = c;
    else if (c === '#' && (i === 0 || /\s/.test(line[i - 1]))) return line.slice(0, i);
  }
  return line;
}

function splitTop(s) {
  const out = [];
  let depth = 0, q = null, cur = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { cur += c; if (c === '\\' && q === '"') cur += s[++i]; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'") q = c;
    if (c === '[' || c === '{') depth++;
    if (c === ']' || c === '}') depth--;
    if (c === ',' && depth === 0) { out.push(cur); cur = ''; continue; }
    cur += c;
  }
  if (cur.trim()) out.push(cur);
  return out.map((x) => x.trim());
}

function keyValue(s, where) {
  const m = s.match(/^("(?:[^"\\]|\\.)*"|'[^']*'|[^:]+?)\s*:(?:\s+(.*)|\s*$)/);
  if (!m) throw new Error(`${where}: "key: value" 형식이 아닙니다`);
  return [scalar(m[1], where), m[2] === undefined ? undefined : m[2].trim()];
}

function scalar(s, where) {
  s = s.trim();
  if (/^[|>]/.test(s) || /^[&*!]/.test(s)) throw new Error(`${where}: 지원하지 않는 YAML 문법 ${s.slice(0, 10)}`);
  if (s.startsWith('[')) {
    if (!s.endsWith(']')) throw new Error(`${where}: 닫히지 않은 목록`);
    return splitTop(s.slice(1, -1)).map((x) => scalar(x, where));
  }
  if (s.startsWith('{')) {
    if (!s.endsWith('}')) throw new Error(`${where}: 닫히지 않은 맵`);
    const o = {};
    for (const part of splitTop(s.slice(1, -1))) { const [k, v] = keyValue(part, where); o[k] = v === undefined ? null : scalar(v, where); }
    return o;
  }
  if (s.startsWith('"')) return JSON.parse(s);
  if (s.startsWith("'")) return s.slice(1, -1).replace(/''/g, "'");
  if (s === '' || s === '~' || s === 'null') return null;
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  return s;
}

function parse(text) {
  const lines = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const t = stripComment(raw).replace(/\s+$/, '');
    if (!t.trim()) return;
    if (t.trim() === '---' || t.trim() === '...') throw new Error(`${i + 1}행: 여러 문서는 지원하지 않습니다`);
    if (/^\t/.test(t)) throw new Error(`${i + 1}행: 탭 들여쓰기`);
    lines.push({ n: i + 1, ind: t.match(/^ */)[0].length, s: t.trim() });
  });
  let pos = 0;

  function block(ind) {
    const first = lines[pos];
    if (first.s.startsWith('- ') || first.s === '-') {
      const arr = [];
      while (pos < lines.length && lines[pos].ind === ind && (lines[pos].s.startsWith('- ') || lines[pos].s === '-')) {
        const l = lines[pos];
        const rest = l.s.slice(1).trim();
        pos++;
        if (!rest) { arr.push(pos < lines.length && lines[pos].ind > ind ? block(lines[pos].ind) : null); continue; }
        if (/^("(?:[^"\\]|\\.)*"|'[^']*'|[^\[{"'][^:]*?)\s*:(\s|$)/.test(rest)) {
          // 목록 안의 맵: 첫 키를 같은 줄에 둔 형태
          const inner = l.ind + 2;
          lines.splice(pos, 0, { n: l.n, ind: inner, s: rest });
          arr.push(block(inner));
        } else arr.push(scalar(rest, `${l.n}행`));
      }
      return arr;
    }
    const obj = {};
    while (pos < lines.length && lines[pos].ind === ind) {
      const l = lines[pos];
      if (l.s.startsWith('- ')) throw new Error(`${l.n}행: 맵 안에 목록 항목이 섞였습니다`);
      const [k, v] = keyValue(l.s, `${l.n}행`);
      pos++;
      if (v !== undefined && v !== '') obj[k] = scalar(v, `${l.n}행`);
      else if (pos < lines.length && lines[pos].ind > ind) obj[k] = block(lines[pos].ind);
      else if (pos < lines.length && lines[pos].ind === ind && lines[pos].s.startsWith('- ')) obj[k] = block(ind);
      else obj[k] = null;
    }
    if (pos < lines.length && lines[pos].ind > ind) throw new Error(`${lines[pos].n}행: 들여쓰기가 맞지 않습니다`);
    return obj;
  }

  if (!lines.length) return null;
  const out = block(lines[0].ind);
  if (pos < lines.length) throw new Error(`${lines[pos].n}행: 들여쓰기가 맞지 않습니다`);
  return out;
}

module.exports = { parse };
