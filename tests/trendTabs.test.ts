import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULTS } from '../src/constants/index.ts';
import { railSearchWord } from '../src/utils/trends.ts';
import { currentTrendTab, shownTrendTabs } from '../src/utils/trendTabs.ts';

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

test('路線のポストは、区間や種別のかっこを外した名前で探す', () => {
  assert.equal(railSearchWord('山陽本線[姫路～三原]'), '山陽本線');
  assert.equal(railSearchWord('中央線(快速)[東京～高尾]'), '中央線');
  assert.equal(railSearchWord('京葉線（各停）'), '京葉線');
  assert.equal(railSearchWord('京急本線'), '京急本線');
  assert.equal(railSearchWord('[臨時]'), '[臨時]');
});
