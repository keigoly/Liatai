// 横に並べる画面の中身（足す・閉じる・隠す・保存・復元・書き換え）のテスト
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addPane, hidePanes, isSourceMode, newPane, openWithSearch, removePane, restorePanes, toSavedPanes, updatePane,
  type PaneRow,
} from '../src/utils/panes.ts';
import type { PaneState } from '../src/types/index.ts';

const MAX = 6;
const pane = (id: string, patch: Partial<PaneState> = {}): PaneState => ({ ...newPane(id), ...patch });
const searching = (id: string, keyword: string, patch: Partial<PaneState> = {}) => pane(id, { view: 'search', keyword, ...patch });
/** 左から count 個を並べて出している。残りは、幅が足りずに隠れている */
const row = (panes: PaneState[], count = panes.length): PaneRow => ({ panes, count });
const ids = ({ panes }: PaneRow) => panes.map(({ id }) => id);

test('開いたばかりの画面は、トレンドから始まる', () => {
  assert.deepEqual(newPane('a'), { id: 'a', view: 'home', homeTab: 'trends', keyword: '', searchSource: 'yahoo' });
});

test('取得元の値を見分ける', () => {
  assert.deepEqual(['yahoo', 'x', 'both', 'X', '', null, 1].map(isSourceMode), [true, true, true, false, false, false, false]);
});

test('「＋」を押すと、開いたばかりの同じ画面が右端に並ぶ。上限を超えない', () => {
  const two = addPane(row([searching('a', '地震')]), 'b', MAX);
  assert.deepEqual(two, row([searching('a', '地震'), newPane('b')]));
  assert.equal(addPane(two, 'c', 2), two);
});

test('隠れている画面がある時の「＋」は、新しく足さずに、それを左から順に戻す', () => {
  const hidden = row([pane('a'), searching('b', '天気'), searching('c', '紅白')], 1);
  const back = addPane(hidden, 'd', 3);
  assert.deepEqual(back, { panes: hidden.panes, count: 2 });
  assert.deepEqual(addPane(back, 'e', 3), { panes: hidden.panes, count: 3 });
});

test('「×」を押すとその画面だけが消え、隠れている画面は隠れたまま。最後の 1 つは残る', () => {
  assert.deepEqual(ids(removePane(row([pane('a'), pane('b'), pane('c')]), 'a')), ['b', 'c']);
  const hidden = removePane(row([pane('a'), pane('b'), pane('c')], 2), 'a');
  assert.deepEqual([ids(hidden), hidden.count], [['b', 'c'], 1]);
  assert.equal(removePane(hidden, 'b'), hidden);
  const two = row([pane('a'), pane('b')]);
  assert.equal(removePane(two, '無い'), two);
});

test('狭めると右端から隠れ、中身は残る。入るなら何も変えない', () => {
  const three = row([pane('a'), searching('b', '天気'), pane('c')]);
  assert.deepEqual(hidePanes(three, 1), { panes: three.panes, count: 1 });
  assert.equal(hidePanes(three, 3), three);
  assert.equal(hidePanes(three, 5), three);
  assert.equal(hidePanes(three, 0).count, 1);
});

test('変えるのは指定した画面だけ', () => {
  const { panes: [a, b], count } = updatePane(row([pane('a'), pane('b')], 1), 'b', { homeTab: 'settings', searchSource: 'x' });
  assert.deepEqual(a, newPane('a'));
  assert.deepEqual(b, pane('b', { homeTab: 'settings', searchSource: 'x' }));
  assert.equal(count, 1);
});

test('検索から開く時は、左端の画面だけを、渡された取得元の検索にする', () => {
  const { panes: [a, b], count } = openWithSearch(row([pane('a', { searchSource: 'both' }), searching('b', '天気')]), '地震', 'x');
  assert.deepEqual(a, searching('a', '地震', { searchSource: 'x' }));
  assert.deepEqual([b.keyword, count], ['天気', 2]);
  assert.equal(openWithSearch(row([pane('a', { searchSource: 'both' })]), '地震', null).panes[0].searchSource, 'both');
});

const named = (...patches: Partial<PaneState>[]) => patches.map((patch, i) => pane(`pane-${i + 1}`, patch));
const search = (keyword: string, patch: Partial<PaneState> = {}): Partial<PaneState> => ({ view: 'search', keyword, ...patch });
const reopen = (current: PaneRow) => restorePanes(JSON.parse(JSON.stringify(toSavedPanes(current))), MAX);

test('並べて使っていた時は、次に開いてもそのまま戻る', () => {
  const current = row(named(search('地震', { searchSource: 'both' }), { searchSource: 'x' }, search('紅白')));
  assert.deepEqual(reopen(current), current);
});

test('検索を見ていない画面は、語を残さない（次に開いた時はトレンドから）', () => {
  const saved = toSavedPanes(row(named(search('地震'), { homeTab: 'settings', keyword: '天気' })));
  assert.deepEqual(saved[1], { keyword: '', searchSource: 'yahoo' });
});

test('1 つだけで使っていた時は、検索中に閉じてもトレンドから始める。選んだ取得元は残す', () => {
  const current = row(named(search('地震', { searchSource: 'both' })));
  assert.deepEqual(reopen(current), row(named({ searchSource: 'both' })));
});

test('隠れた画面は、次に開いた時も隠れたままで、中身は残る', () => {
  assert.deepEqual(reopen(row(named(search('地震'), search('天気'), {}), 1)), row(named({}, search('天気'), {}), 1));
  assert.deepEqual(reopen(row(named(search('地震'), {}, search('天気')), 2)), row(named(search('地震'), {}, search('天気')), 2));
});

test('無くした項目が入った、前の版の並びも読める', () => {
  const saved = [{ keyword: '', searchSource: 'both', trendSource: 'x', onceSource: null }, { keyword: '地震', searchSource: 'yahoo', trendSource: 'yahoo', onceSource: 'x' }];
  assert.deepEqual(restorePanes(saved, MAX), row(named({ searchSource: 'both' }, search('地震'))));
});

test('何も保存していない時や壊れた値の時は、開いたばかりの画面 1 つから始める', () => {
  for (const value of [null, '[]', {}, [], [null, 1]]) assert.deepEqual(restorePanes(value, MAX), row(named({})));
  const broken = [{ keyword: 3, searchSource: 'z' }, null, { keyword: ' 地震 ', isHidden: 'はい' }, ...Array(9).fill({ keyword: '余り' })];
  assert.deepEqual(restorePanes(broken, 2), row(named({}, search('地震'))));
  assert.equal(restorePanes([{ isHidden: true }], MAX).count, 1);
});
