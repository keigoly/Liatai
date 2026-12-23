// Yahoo! と X の合流、X の新着の差し込みの回帰テスト。
//
// 実行: npm test （Node の型ストリップ・依存追加なし）

import test from 'node:test';
import assert from 'node:assert/strict';

import { appendOlderX, mergeChronological, mergePendingX, receiveNewX, startXFeed } from '../src/utils/mergeFeeds.ts';
import type { Tweet, XPostDetail } from '../src/types/index';

const DETAIL: XPostDetail = {
  links: [], mentions: [], hashtags: [], cashtags: [], media: [], sensitive: false,
  replyCount: 0, repostCount: 0, likeCount: 0, viewCount: 0,
};
const tweet = (id: string, createdAt: number, extra: Partial<Tweet> = {}): Tweet => ({
  id, createdAt, text: '', url: '', timestamp: '', author: '', handle: '', iconUrl: '', isBest: false, ...extra,
});
const yahoo = (n: number) => tweet(String(n), n);
const x = (n: number) => tweet(String(n), n, { x: DETAIL });
const ids = (list: Tweet[]) => list.map((t) => t.id);
const OPTIONS = { hasGap: false, isScrolled: false, max: 50 };

test('mergeChronological: 2 つの出所を新しい順の 1 本にする', () => {
  assert.deepEqual(ids(mergeChronological([yahoo(40), yahoo(20)], [x(30), x(10)])), ['40', '30', '20', '10']);
});

test('mergeChronological: 同じ投稿は 1 つにし、X から取った方を残す（並べる順によらない）', () => {
  for (const merged of [mergeChronological([yahoo(20)], [x(20)]), mergeChronological([x(20)], [yahoo(20)])]) {
    assert.equal(merged.length, 1);
    assert.ok(merged[0].x);
  }
});

test('mergeChronological: ベストポストは先頭に置き、一覧側の同じ投稿は消す', () => {
  const best = tweet('5', 5, { isBest: true });
  const merged = mergeChronological([best, yahoo(40)], [x(30), x(5)]);
  assert.deepEqual(ids(merged), ['5', '40', '30']);
  assert.ok(merged[0].isBest);
});

test('mergeChronological: 同じ時刻は ID の大きい方が新しい（桁数が違っても数として比べる）', () => {
  assert.deepEqual(ids(mergeChronological([tweet('999', 1), tweet('1000', 1)])), ['1000', '999']);
});

test('mergeChronological: 元の配列を書き換えない', () => {
  const list = [yahoo(10), yahoo(20)];
  mergeChronological(list, [x(30)]);
  assert.deepEqual(ids(list), ['10', '20']);
});

test('receiveNewX: 先頭にいる時は上へ足す。知っている投稿は足さない', () => {
  const feed = startXFeed([x(20), x(10)], false);
  assert.deepEqual(ids(receiveNewX(feed, [x(30), x(20)], OPTIONS).posts), ['30', '20', '10']);
  assert.equal(receiveNewX(feed, [x(20)], OPTIONS), feed);
  assert.equal(receiveNewX(feed, [], OPTIONS), feed);
});

test('receiveNewX: 間が抜けた時は繋げずに入れ替え、続きを取れるようにする', () => {
  const next = receiveNewX(startXFeed([x(20), x(10)], false), [x(90), x(80)], { ...OPTIONS, hasGap: true });
  assert.deepEqual(ids(next.posts), ['90', '80']);
  assert.equal(next.hasMore, true);
});

test('receiveNewX: スクロール中は一覧を動かさずに溜め、押した時に出す', () => {
  const scrolled = { ...OPTIONS, isScrolled: true };
  const feed = startXFeed([x(20), x(10)], false);
  const one = receiveNewX(feed, [x(30)], scrolled);
  const two = receiveNewX(one, [x(40), x(30)], scrolled);
  assert.deepEqual(ids(two.posts), ['20', '10']);
  assert.deepEqual(ids(two.pending), ['40', '30']);
  assert.deepEqual(ids(mergePendingX(two, 50).posts), ['40', '30', '20', '10']);
  // 自分で先頭へ戻った後に届いた時は、溜めた分も一緒に出る
  assert.deepEqual(ids(receiveNewX(two, [x(50)], OPTIONS).posts), ['50', '40', '30', '20', '10']);
});

test('receiveNewX: スクロール中に間が抜けたら、出す時に入れ替える', () => {
  const scrolled = { ...OPTIONS, isScrolled: true };
  const gap = receiveNewX(startXFeed([x(20)], false), [x(90), x(80)], { ...scrolled, hasGap: true });
  assert.deepEqual(ids(gap.posts), ['20']);
  const more = receiveNewX(gap, [x(95)], scrolled);
  const shown = mergePendingX(more, 50);
  assert.deepEqual(ids(shown.posts), ['95', '90', '80']);
  assert.equal(shown.hasMore, true);
  assert.equal(shown.pending.length, 0);
});

test('receiveNewX: 上限で古い分を落としたら、もう一度「もっと見る」で取れる', () => {
  const next = receiveNewX(startXFeed([x(20), x(10)], false), [x(30)], { ...OPTIONS, max: 2 });
  assert.deepEqual(ids(next.posts), ['30', '20']);
  assert.equal(next.hasMore, true);
});

test('appendOlderX: 続きを後ろに足し、重なりは落とす', () => {
  const next = appendOlderX(startXFeed([x(30), x(20)], true), [x(20), x(10)], false);
  assert.deepEqual(ids(next.posts), ['30', '20', '10']);
  assert.equal(next.hasMore, false);
});

test('mergeChronological: ベストポストが入れ替わっても、前のベストポストはふつうの投稿として残る', () => {
  const best = (n: number) => tweet(String(n), n, { isBest: true });
  const merged = mergeChronological([best(90), yahoo(80), best(15), yahoo(10)], [x(30), x(15)]);
  assert.deepEqual(ids(merged), ['90', '80', '30', '15', '10']);
  assert.deepEqual(merged.map((t) => t.isBest), [true, false, false, false, false]);
  assert.ok(merged[3].x);
  assert.deepEqual(ids(mergeChronological([best(90), best(15)], [x(30)])), ['90', '30', '15']);
  assert.equal(mergeChronological([best(90), best(15)], [x(30)])[2].isBest, false);
});
