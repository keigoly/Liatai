// 過去のポストの一覧に、届いた分を足す処理のテスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { appendPast, EMPTY_PAST, oldestPast } from '../src/utils/pastList.ts';
import type { Tweet } from '../src/types/index.ts';

const post = (n: number): Tweet => ({ id: String(n), createdAt: n, text: '', url: '', timestamp: '', author: '', handle: '', iconUrl: '', isBest: false });
/** from から新しい順に count 件 */
const page = (from: number, count = 10) => Array.from({ length: count }, (_, i) => post(from - i));

test('届いた順に下へ足し、読み込んだ件数と残りの件数を数える', () => {
  const one = appendPast(EMPTY_PAST, page(1000), 25);
  const two = appendPast(one, page(990), 15);
  assert.deepEqual([one.count, one.left, two.count, two.left], [10, 25, 20, 15]);
  assert.deepEqual(two.blocks.flat().map((t) => t.id), page(1000, 20).map((t) => t.id));
  assert.equal(oldestPast(two)?.id, '981');
  assert.equal(oldestPast(EMPTY_PAST), undefined);
});

test('100 件ずつの束にする。いっぱいになった束は、足しても同じもののまま（描き直さない）', () => {
  let list = EMPTY_PAST;
  for (let i = 0; i < 12; i++) list = appendPast(list, page(1000 - i * 10), 500);
  assert.deepEqual(list.blocks.map((b) => b.length), [100, 20]);
  const next = appendPast(list, page(880), 490);
  assert.equal(next.blocks[0], list.blocks[0]);
  assert.deepEqual(next.blocks.map((b) => b.length), [100, 30]);
});

test('一度に何百件届いても、100 件ずつの束に分ける', () => {
  const one = appendPast(EMPTY_PAST, page(1000, 50), 500);
  const two = appendPast(one, page(950, 270), 230);
  assert.deepEqual(two.blocks.map((b) => b.length), [100, 100, 100, 20]);
  assert.deepEqual(two.blocks.flat().map((t) => t.id), page(1000, 320).map((t) => t.id));
  assert.deepEqual([two.count, two.left], [320, 230]);
});

test('重なって届いた投稿は足さない。1 件も増えなければ、そこで終わりにする（同じ所を取り続けない）', () => {
  const one = appendPast(EMPTY_PAST, page(1000), 100);
  const overlapped = appendPast(one, page(995), 90);
  assert.deepEqual([overlapped.count, overlapped.left], [15, 90]);
  assert.deepEqual([appendPast(one, page(1000), 90).count, appendPast(one, page(1000), 90).left], [10, 0]);
  assert.deepEqual(appendPast(EMPTY_PAST, [], 0), EMPTY_PAST);
});

test('残りの件数は負にならない', () => {
  assert.equal(appendPast(EMPTY_PAST, page(1000), -3).left, 0);
});
