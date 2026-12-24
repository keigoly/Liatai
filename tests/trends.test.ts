// 取れたトレンドを、前の分と重ねたり、つないだりする処理の回帰テスト。
//
// 実行: npm test （Node の型ストリップ・依存追加なし）

import test from 'node:test';
import assert from 'node:assert/strict';

import { TRENDS_KEEP_MS, TREND_INTERVAL_OPTIONS } from '../src/constants/index.ts';
import { joinTrends, keepRecent, NO_PAGE, NO_TRENDS, renewPage } from '../src/utils/trends.ts';
import type { LoadedTrends, TrendPage, TrendResult, TrendState, Tweet } from '../src/types/index';

const NOW = 1_800_000_000_000;

/** 空白で区切った語の一覧。語の後ろに + か - を付けると、上がった・下がったになる */
const trends = (updateTime: string, words: string): LoadedTrends => ({
  at: NOW,
  updateTime,
  items: words.split(' ').map((word, i) => ({
    rank: i + 1,
    keyword: word.replace(/[+-]$/, ''),
    state: ({ '+': 'up', '-': 'down' } as Record<string, TrendState>)[word.at(-1) ?? ''] ?? 'keep',
  })),
});
const shown = ({ updateTime, items }: TrendResult) => [updateTime, ...items.map((i) => `${i.rank}${i.keyword}${{ up: '+', down: '-', keep: '', new: '*' }[i.state]}`)].join(' ');

test('joinTrends: 上下の印が付く一覧はそのまま使い、その下に続きを足す', () => {
  const page = trends('20:16更新', 'A B- C+');
  assert.equal(shown(joinTrends(page, trends('20:10更新', 'A+ B C D+ E'))), '20:16更新 1A 2B- 3C+ 4D+ 5E');
  assert.equal(shown(page), '20:16更新 1A 2B- 3C+');
});

test('joinTrends: 取った時刻がずれて順位が違っていても、同じ語を 2 度出さず、順位も飛ばさない', () => {
  assert.equal(shown(joinTrends(trends('20:21更新', 'A X+ B'), trends('20:10更新', 'A B C D X'))), '20:21更新 1A 2X+ 3B 4C 5D');
});

test('joinTrends: 順位に抜けのある一覧でも、同じ順位が 2 つ並ばない', () => {
  const page = trends('20:16更新', 'A B C-');
  page.items[2].rank = 4;
  assert.equal(shown(joinTrends(page, trends('20:10更新', 'A B X C D'))), '20:16更新 1A 2B 3C- 4X 5D');
});

test('joinTrends: 片方しか取れていない時は、取れた方だけになる', () => {
  assert.equal(shown(joinTrends(trends('20:16更新', 'A- B'), NO_TRENDS)), '20:16更新 1A- 2B');
  assert.equal(shown(joinTrends(NO_TRENDS, trends('20:10更新', 'A B+ C'))), '20:10更新 1A 2B+ 3C');
  assert.equal(shown(joinTrends(NO_TRENDS, NO_TRENDS)), '');
});

test('keepRecent: 取り直せなかった方は、前の分を使う。古くなり過ぎていたら使わない', () => {
  const previous = trends('20:10更新', 'A B C');
  assert.equal(keepRecent(previous, NO_TRENDS, NOW + TRENDS_KEEP_MS), previous);
  assert.equal(keepRecent(previous, NO_TRENDS, NOW + TRENDS_KEEP_MS + 1), NO_TRENDS);
  assert.equal(keepRecent(NO_TRENDS, NO_TRENDS, NOW), NO_TRENDS);
});

const PAGE: TrendPage = { ...trends('20:10更新', 'A B'), popularPosts: [{ id: '1' } as Tweet], railDelays: [{ area: '関東', lines: ['山手線'] }] };

test('renewPage: 読めた部分だけが新しくなり、読めなかった部分は、前の物と、その時刻が残る', () => {
  const first = renewPage(NO_PAGE, PAGE, NOW);
  assert.deepEqual([first.top.at, first.popular, first.rail], [NOW, { posts: PAGE.popularPosts, at: NOW }, { areas: PAGE.railDelays, at: NOW }]);

  const later = NOW + 60_000;
  const noPosts = renewPage(first, { ...PAGE, updateTime: '20:11更新', popularPosts: undefined }, later);
  assert.equal(noPosts.popular, first.popular);
  assert.deepEqual([noPosts.top.updateTime, noPosts.top.at, noPosts.rail.at], ['20:11更新', later, later]);

  const onlyPosts = renewPage(first, { updateTime: '', items: [], popularPosts: [] }, later);
  assert.equal(onlyPosts.top, first.top);
  assert.equal(onlyPosts.rail, first.rail);
  assert.deepEqual(onlyPosts.popular, { posts: [], at: later });
});

test('renewPage: 遅れている路線が 1 つも無いのは、読めたことになる', () => {
  const none = [{ area: '関東', lines: [] }];
  assert.deepEqual(renewPage(renewPage(NO_PAGE, PAGE, NOW), { ...PAGE, railDelays: none }, NOW + 1).rail, { areas: none, at: NOW + 1 });
});

test('renewPage: 読めないまま時間がたったら、前の物も出さない', () => {
  const first = renewPage(NO_PAGE, PAGE, NOW);
  assert.deepEqual(renewPage(first, NO_TRENDS, NOW + TRENDS_KEEP_MS), first);
  assert.deepEqual(renewPage(first, NO_TRENDS, NOW + TRENDS_KEEP_MS + 1), NO_PAGE);
});

test('TRENDS_KEEP_MS: 自動更新のどの間隔でも、1 回の失敗では消えない', () => {
  assert.ok(TREND_INTERVAL_OPTIONS.every(({ value }) => value + 60_000 < TRENDS_KEEP_MS));
});
