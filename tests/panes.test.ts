// 横に並べる画面の中身（足す・閉じる・隠す・保存・復元・書き換え）のテスト
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addPane, bringBack, hidePanes, newPane, openWithSearch, removePane, restorePanes, toSavedPanes, updatePane,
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
  assert.deepEqual(newPane('a'), { id: 'a', view: 'home', homeTab: 'trends', keyword: '' });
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

test('最前面のウィンドウから戻ると、入りきらずに隠れていた画面がまた出る。前から隠れていた画面と、閉じた画面は出さない', () => {
  const six = row([pane('a'), searching('b', '天気'), pane('c'), pane('d'), pane('e'), pane('f')]);
  assert.deepEqual(bringBack(hidePanes(six, 3), 0), six);
  assert.equal(bringBack({ ...six, count: 1 }, 2).count, 4, '4 つ出していて、2 つは前から隠れていた');
  const closed = bringBack(removePane(hidePanes(six, 3), 'b'), 0);
  assert.deepEqual([ids(closed), closed.count], [['a', 'c', 'd', 'e', 'f'], 5]);
  assert.equal(bringBack(addPane({ ...six, count: 3 }, 'g', MAX), 4).count, 4, '最前面のウィンドウの中で足した画面は、出したまま');
});

test('変えるのは指定した画面だけ', () => {
  const { panes: [a, b], count } = updatePane(row([pane('a'), pane('b')], 1), 'b', { homeTab: 'settings' });
  assert.deepEqual(a, newPane('a'));
  assert.deepEqual(b, pane('b', { homeTab: 'settings' }));
  assert.equal(count, 1);
});

test('検索から開く時は、左端の画面だけを、その語の検索にする', () => {
  const { panes: [a, b], count } = openWithSearch(row([pane('a'), searching('b', '天気')]), '地震');
  assert.deepEqual(a, { ...searching('a', '地震'), period: undefined });
  assert.deepEqual([b.keyword, count], ['天気', 2]);
});

test('検索から開く時に期間があれば、過去のポストから始める。無ければ、前の期間は残さない', () => {
  const past = { since: 100, until: 200 };
  const opened = openWithSearch(row([pane('a')]), '地震', past);
  assert.deepEqual(opened.panes[0], { ...searching('a', '地震'), period: past });
  assert.equal(openWithSearch(opened, '天気').panes[0].period, undefined);
});

const named = (...patches: Partial<PaneState>[]) => patches.map((patch, i) => pane(`pane-${i + 1}`, patch));
const search = (keyword: string): Partial<PaneState> => ({ view: 'search', keyword });
const NOW = new Date(2026, 11, 23, 22).getTime();
const reopen = (current: PaneRow, now = NOW) => restorePanes(JSON.parse(JSON.stringify(toSavedPanes(current))), MAX, now);

test('並べて使っていた時は、次に開いてもそのまま戻る', () => {
  const current = row(named(search('地震'), {}, search('紅白')));
  assert.deepEqual(reopen(current), current);
});

test('検索を見ていない画面は、語を残さない（次に開いた時はトレンドから）', () => {
  const saved = toSavedPanes(row(named(search('地震'), { homeTab: 'settings', keyword: '天気' })));
  assert.deepEqual(saved[1], { keyword: '' });
});

test('1 つだけで使っていた時は、検索中に閉じてもトレンドから始める', () => {
  assert.deepEqual(reopen(row(named(search('地震')))), row(named({})));
});

test('隠れた画面は、次に開いた時も隠れたままで、中身は残る', () => {
  assert.deepEqual(reopen(row(named(search('地震'), search('天気'), {}), 1)), row(named({}, search('天気'), {}), 1));
  assert.deepEqual(reopen(row(named(search('地震'), {}, search('天気')), 2)), row(named(search('地震'), {}, search('天気')), 2));
});

const period = { since: NOW / 1000 - 7200, until: NOW / 1000 - 3601 };

test('過去のポストを見ていた画面は、何日経っても、その期間のまま戻る（30 日を過ぎたら、保存したポストが出る）', () => {
  const current = row(named({ ...search('地震'), period }, search('天気')));
  assert.deepEqual(reopen(current), current);
  assert.deepEqual(reopen(current, NOW + 31 * 86400000), current);
});

test('期間は、検索を見ている画面にだけ残す', () => {
  assert.deepEqual(toSavedPanes(row(named({ keyword: '地震', period }, {})))[0], { keyword: '' });
  assert.deepEqual(toSavedPanes(row(named({ ...search('地震'), period })))[0], { keyword: '' });
  assert.deepEqual(restorePanes([{ keyword: '', period }, {}], MAX, NOW), row(named({}, {})));
});

test('知らない項目が入っている並びも読み、その項目は持ち込まない', () => {
  assert.deepEqual(restorePanes([{ keyword: '', other: 'a' }, { keyword: '地震', other: null }], MAX, NOW), row(named({}, search('地震'))));
});

test('何も保存していない時や壊れた値の時は、開いたばかりの画面 1 つから始める', () => {
  for (const value of [null, '[]', {}, [], [null, 1]]) assert.deepEqual(restorePanes(value, MAX, NOW), row(named({})));
  const broken = [{ keyword: 3 }, null, { keyword: ' 地震 ', isHidden: 'はい' }, ...Array(9).fill({ keyword: '余り' })];
  assert.deepEqual(restorePanes(broken, 2, NOW), row(named({}, search('地震'))));
  assert.equal(restorePanes([{ isHidden: true }], MAX, NOW).count, 1);
});
