import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULTS } from '../src/constants/index.ts';
import { railSearchWord } from '../src/utils/trends.ts';
import { arrangeTrendTabs, currentTrendTab, moveTrendTab, shownTrendTabs } from '../src/utils/trendTabs.ts';

test('はじめは、全部のタブが出て、ランキングが一番左', () => {
  assert.equal(shownTrendTabs(DEFAULTS.TREND_TABS).length, DEFAULTS.TREND_TABS.length);
  assert.equal(shownTrendTabs(DEFAULTS.TREND_TABS)[0], 'ranking');
});

test('オンのタブだけを、並べた順に出す', () => {
  assert.deepEqual(shownTrendTabs([
    { tab: 'railway', isOn: true }, { tab: 'ranking', isOn: false }, { tab: 'popular', isOn: true },
  ]), ['railway', 'popular']);
});

test('全部オフの時と、並びが無い時は、ランキングだけを出す', () => {
  assert.deepEqual(shownTrendTabs(DEFAULTS.TREND_TABS.map((item) => ({ ...item, isOn: false }))), ['ranking']);
  assert.deepEqual(shownTrendTabs([]), ['ranking']);
});

test('選んでいない時と、選んだタブがオフになった時は、一番左を見る', () => {
  assert.equal(currentTrendTab(['popular', 'ranking']), 'popular');
  assert.equal(currentTrendTab(['popular', 'ranking'], 'ranking'), 'ranking');
  assert.equal(currentTrendTab(['popular', 'ranking'], 'railway'), 'popular');
});

test('保存してあった並びと、オン・オフを、そのまま使う', () => {
  const saved = DEFAULTS.TREND_TABS.map((item, i) => ({ ...item, isOn: i % 2 === 0 })).reverse();
  assert.deepEqual(arrangeTrendTabs(saved), saved);
});

test('足りないタブは後ろにオンで足し、知らない名前と重なりは除く', () => {
  const arranged = arrangeTrendTabs([
    { tab: 'sports', isOn: false }, { tab: 'money', isOn: true }, null, 'ranking', { tab: 'sports', isOn: true }, { tab: 'ranking' },
  ]);
  assert.deepEqual(arranged.slice(0, 2), [{ tab: 'sports', isOn: false }, { tab: 'ranking', isOn: true }]);
  assert.deepEqual(arranged.slice(2).map(({ tab }) => tab), ['popular', 'railway', 'entertainment', 'anime']);
  assert.ok(arranged.slice(2).every(({ isOn }) => isOn));
});

test('並びとして読めない物は、はじめの並びにする', () => {
  for (const broken of [null, undefined, 'ranking', 6, {}, []]) assert.deepEqual(arrangeTrendTabs(broken), DEFAULTS.TREND_TABS);
});

test('タブを別の場所へ移す。元の並びは書き換えない', () => {
  const names = (items: { tab: string }[]) => items.map(({ tab }) => tab).join();
  const items = DEFAULTS.TREND_TABS.slice(0, 3);
  assert.equal(names(moveTrendTab(items, 'ranking', 2)), 'popular,railway,ranking');
  assert.equal(names(moveTrendTab(items, 'railway', 0)), 'railway,ranking,popular');
  assert.equal(names(moveTrendTab(items, 'popular', 2)), 'ranking,railway,popular');
  for (const to of [-1, 3, 0]) assert.equal(moveTrendTab(items, 'ranking', to), items);
  assert.equal(names(items), 'ranking,popular,railway');
});

test('路線のポストは、区間や種別のかっこを外した名前で探す', () => {
  assert.equal(railSearchWord('山陽本線[姫路～三原]'), '山陽本線');
  assert.equal(railSearchWord('中央線(快速)[東京～高尾]'), '中央線');
  assert.equal(railSearchWord('京葉線（各停）'), '京葉線');
  assert.equal(railSearchWord('京急本線'), '京急本線');
  assert.equal(railSearchWord('[臨時]'), '[臨時]');
});
