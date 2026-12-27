// フォルダの中のワードを、別のフォルダへ移す計算のテスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { moveWords, roomIn } from '../src/utils/folderWords.ts';
import { merge3Folders } from '../src/utils/syncMerge.ts';
import { collectIds, diffDeleted } from '../src/utils/tombstones.ts';
import type { FolderItem, RegisteredItem } from '../src/types/index.ts';

const word = (id: string, text = `t-${id}`): RegisteredItem => ({ id, text });
const folder = (id: string, words: string[]): FolderItem => ({ id, name: `F-${id}`, color: '#1d9bf0', isPinned: false, items: words.map((w) => word(w)) });
const many = (id: string, count: number) => folder(id, Array.from({ length: count }, (_, i) => `${id}${i}`));
const shape = (folders: FolderItem[]) => folders.map(({ id, items }) => `${id}:[${items.map((w) => w.id).join()}]`);
const pick = ({ items }: FolderItem, ...ids: string[]) => items.filter(({ id }) => ids.includes(id));

const A = folder('A', ['a1', 'a2', 'a3', 'a4']);
const B = folder('B', ['b1']);
const C = folder('C', []);

test('選んだワードだけが、元の並びのまま、移動先の一番上に入る。ほかのフォルダは変わらない', () => {
  const moved = moveWords([A, B, C], 'A', 'B', pick(A, 'a4', 'a2'));
  assert.deepEqual(shape(moved), ['A:[a1,a3]', 'B:[a2,a4,b1]', 'C:[]']);
  assert.equal(moved[2], C);
  assert.deepEqual(shape([A, B, C]), ['A:[a1,a2,a3,a4]', 'B:[b1]', 'C:[]'], '元の値は書き換えない');
});

test('1 件だけでも、全部でも移せる', () => {
  assert.deepEqual(shape(moveWords([A, B], 'A', 'B', pick(A, 'a1'))), ['A:[a2,a3,a4]', 'B:[a1,b1]']);
  assert.deepEqual(shape(moveWords([A, B], 'A', 'B', A.items)), ['A:[]', 'B:[a1,a2,a3,a4,b1]']);
});

test('編集中で、まだ保存していないワードと書き換えも、そのまま移る', () => {
  const moved = moveWords([A, B], 'A', 'B', [word('a1', '書き換えた'), word('new', '足したばかり')]);
  assert.deepEqual(moved[1].items.map(({ text }) => text), ['書き換えた', '足したばかり', 't-b1']);
  assert.deepEqual(shape(moved)[0], 'A:[a2,a3,a4]');
});

test('移動先が無くなっていた時は、何も変えない（ワードを失わない）', () => {
  const folders = [A, C];
  assert.equal(moveWords(folders, 'A', 'B', A.items), folders);
});

test('移動元が無くなっていた時も、何も変えない（ワードには「消した」の印が付いていて、移した先からも消える）', () => {
  const folders = [B, C];
  assert.equal(moveWords(folders, 'A', 'B', A.items), folders);
});

test('移動先に入るのは 100 件まで。入りきらない時は、何も変えない', () => {
  const folders = [A, many('M', 97)];
  assert.equal(roomIn(folders[1]), 3);
  assert.equal(moveWords(folders, 'A', 'M', A.items), folders);
  assert.equal(moveWords(folders, 'A', 'M', pick(A, 'a1', 'a2', 'a3'))[1].items.length, 100);
  assert.equal(roomIn(many('M', 100)), 0);
  assert.equal(roomIn(many('M', 103)), 0, '前の版で 100 件を超えて入っているフォルダ');
});

test('同じ移動が 2 回走っても、ワードは増えない', () => {
  const once = moveWords([A, B], 'A', 'B', pick(A, 'a1', 'a2'));
  assert.deepEqual(shape(moveWords(once, 'A', 'B', pick(A, 'a1', 'a2'))), shape(once));
});

test('同期: まとめて移しても「消した」とは伝わらず、相手のデバイスでの追加と両方が残る', () => {
  const base = [A, B];
  const local = moveWords(base, 'A', 'B', pick(A, 'a1', 'a3'));
  assert.deepEqual(diffDeleted(collectIds('folders', base), collectIds('folders', local), 0), []);
  const remote = [{ ...A, items: [...A.items, word('a5')] }, { ...B, items: [...B.items, word('b2')] }];
  assert.deepEqual(shape(merge3Folders(base, local, remote)), ['A:[a2,a4,a5]', 'B:[a1,a3,b1,b2]']);
});
