// リンクで共有: ポストの番号の詰め方
import test from 'node:test';
import assert from 'node:assert/strict';
import { SHARE } from '../src/constants/index.ts';
import { packIds } from '../src/utils/shareLink.ts';

const START = Date.UTC(2026, 10, 27);
const idAt = (ms: number, low = 0): string => (((BigInt(ms) - 1288834974657n) << 22n) + BigInt(low)).toString();

// 送ったリンクは後に残る。同じ見本が、受け取るページの試験にもある
const SAMPLES: [string, string[]][] = [
  ['1.AADtO1esfgAAA.oQH', ['2136794151121846272']],
  ['1.ApTtO1esfgAAAH0CWtDajyWlLu.j4u', ['2136794151121846272', '2136794167900296839', '2136794530710552575']],
  ['1.AdDsB6OzfgACbmn7EGAAAK.Yqu', ['2125967813637046349', '2136839445410742360']],
];

test('同じ番号からは、いつも同じ文字ができる', () => {
  for (const [text, ids] of SAMPLES) assert.equal(packIds(ids), text);
});

test('番号の順と重なりは、できる文字に影響しない', () => {
  const [text, ids] = SAMPLES[1];
  assert.equal(packIds([...ids].reverse()), text);
  assert.equal(packIds([...ids, ids[0]]), text);
});

test('入れられるのは、1 件から上限まで', () => {
  const many = Array.from({ length: SHARE.MAX_POSTS + 1 }, (_, i) => idAt(START + i));
  assert.throws(() => packIds([]), RangeError);
  assert.throws(() => packIds(many), RangeError);
  assert.doesNotThrow(() => packIds(many.slice(1)));
});

test('上限まで入れたリンクも、Discord の 2,000 文字に収まる', () => {
  const YEAR_MS = 365 * 86400000;
  for (const span of [1000, 86400000, 30 * 86400000, YEAR_MS]) {
    const even = Array.from({ length: SHARE.MAX_POSTS }, (_, i) => idAt(START - Math.floor((span / SHARE.MAX_POSTS) * i), i * 20971));
    const uneven = [...even.slice(1), idAt(START - YEAR_MS)];
    for (const ids of [even, uneven]) assert.ok((SHARE.URL + packIds(ids)).length < 2000, `${span}`);
  }
});

test('リンクは、アプリに外されない文字だけでできていて、記号では終わらない', () => {
  for (let i = 0; i < 2000; i++) assert.match(packIds([idAt(START + i * 977, i)]), /^1\.[\w-]+\.[A-Za-z0-9]{3}$/);
});
