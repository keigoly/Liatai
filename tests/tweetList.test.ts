// Yahoo! の一覧に、新着と「もっと見る」の続きを足す処理の回帰テスト。
//
// 実行: npm test （Node の型ストリップ・依存追加なし）

import test from 'node:test';
import assert from 'node:assert/strict';

import { appendOlder, newestOf, oldestIdOf, prependNewer, restartFrom } from '../src/utils/tweetList.ts';
import type { Tweet, TweetList } from '../src/types/index';

const tweet = (n: number, extra: Partial<Tweet> = {}): Tweet => ({
  id: String(n), createdAt: n, text: '', url: '', timestamp: '', author: '', handle: '', iconUrl: '', isBest: false, ...extra,
});
const best = (n: number) => tweet(n, { isBest: true });
const reply = (n: number) => tweet(n, { replyTo: '@someone' });
const list = (tweets: Tweet[], hasMore = true): TweetList => ({ tweets, hasMore });
const ids = ({ tweets }: TweetList) => tweets.map((t) => Number(t.id));
const bests = ({ tweets }: TweetList) => tweets.filter((t) => t.isBest).map((t) => Number(t.id));

test('prependNewer: 新着を上に足す。すでにある投稿と、重なって届いた投稿は足さない', () => {
  const before = list([tweet(20), tweet(10)]);
  assert.deepEqual(ids(prependNewer(before, [tweet(40), tweet(30), tweet(40), tweet(20)], 50)), [40, 30, 20, 10]);
  assert.deepEqual(ids(before), [20, 10]);
});

test('prependNewer: 新しい投稿が無ければ、同じ一覧をそのまま返す（描き直さない）', () => {
  const before = list([tweet(20), tweet(10)]);
  assert.equal(prependNewer(before, [tweet(20)], 50), before);
  assert.equal(prependNewer(before, [], 1), before);
});

test('prependNewer: 上限を超えた古い分を落とした時は、「もっと見る」で取り直せる', () => {
  const next = prependNewer(list([tweet(20), tweet(10)], false), [tweet(30)], 2);
  assert.deepEqual(ids(next), [30, 20]);
  assert.equal(next.hasMore, true);
});

test('prependNewer: 終わりまで出していて、何も落としていなければ、続きは無いまま', () => {
  assert.equal(prependNewer(list([tweet(20), tweet(10)], false), [tweet(30)], 3).hasMore, false);
});

test('prependNewer: ベストポストが入れ替わったら、前のベストポストはふつうの投稿に戻る', () => {
  const next = prependNewer(list([best(5), tweet(30), tweet(20)]), [best(30), tweet(40), tweet(30)], 50);
  assert.deepEqual(ids(next), [30, 40, 5, 20]);
  assert.deepEqual(bests(next), [30]);
});

test('prependNewer: 溜めてあった分に前のベストポストが混ざっていても、ベストポストは 1 つ', () => {
  const next = prependNewer(list([best(5), tweet(20)]), [best(7), tweet(40), best(6), tweet(30)], 50);
  assert.deepEqual(ids(next), [7, 40, 6, 30, 5, 20]);
  assert.deepEqual(bests(next), [7]);
});

test('prependNewer: 後ろに並ぶ新しい返信より先に、古い投稿を落とす。落とした分は「もっと見る」の起点より古い', () => {
  const next = prependNewer(list([tweet(40), tweet(20), tweet(10), reply(30), reply(5)]), [tweet(60), reply(50)], 5);
  assert.deepEqual(ids(next), [60, 50, 40, 20, 30]);
  assert.equal(oldestIdOf(next.tweets), '20');
});

test('restartFrom: 前の一覧と繋がらない新着は、下に前の分を残さず、新着だけの一覧にする', () => {
  const next = restartFrom(list([tweet(20), tweet(10)], false), [tweet(90), tweet(80), reply(85)], 50);
  assert.deepEqual(ids(next), [90, 80, 85]);
  assert.equal(next.hasMore, true);
});

test('restartFrom: ベストポストは一番上に 1 つ。新着に無ければ前のものを残し、重なって届いた分は出さない', () => {
  assert.deepEqual(ids(restartFrom(list([best(5), tweet(20)]), [tweet(90), tweet(80)], 50)), [5, 90, 80]);
  const next = restartFrom(list([best(5), tweet(20)]), [tweet(90), best(7), tweet(80), best(6), tweet(7)], 50);
  assert.deepEqual(ids(next), [7, 90, 80, 6]);
  assert.deepEqual(bests(next), [7]);
});

test('restartFrom: 上限を超える時は、新しい方から残す', () => {
  assert.deepEqual(ids(restartFrom(list([best(5), tweet(20)]), [tweet(90), tweet(70), reply(80)], 3)), [5, 90, 80]);
});

test('newestOf: 返信も、ふつうの投稿も、新しい方から残す。並びは変えない', () => {
  const posts = [tweet(40), tweet(20), tweet(10), reply(30), reply(5)];
  assert.deepEqual(newestOf(posts, 3).map((t) => t.id), ['40', '20', '30']);
  assert.equal(newestOf(posts, 5), posts);
});

test('newestOf: ベストポストは、時刻ではなく、すぐ上の投稿と一緒に残すか落とす', () => {
  const former = tweet(1, { wasBest: true });
  assert.deepEqual(newestOf([best(2), tweet(40), former, tweet(30), tweet(20)], 4).map((t) => t.id), ['2', '40', '1', '30']);
  assert.deepEqual(newestOf([tweet(40), tweet(30), tweet(20), former, reply(35)], 3).map((t) => t.id), ['40', '30', '35']);
});

test('newestOf: 同じ秒の投稿は、番号の大きい方を残す（番号で取る続きと、間が抜けないように）', () => {
  const at = (id: string) => tweet(0, { id, createdAt: 100 });
  const next = newestOf([at('2003'), at('2001'), at('2004'), at('2002')], 2);
  assert.deepEqual(next.map((t) => t.id), ['2003', '2004']);
  assert.equal(oldestIdOf(next), '2003');
});

test('appendOlder: 続きを下に足す。ベストポストとして出してある投稿は、もう一度出さない', () => {
  const next = appendOlder(list([best(7), tweet(20), tweet(10)]), [tweet(9), tweet(8), tweet(7)]);
  assert.deepEqual(ids(next), [7, 20, 10, 9, 8]);
  assert.equal(next.hasMore, true);
});

test('appendOlder: 続きが無いと分かるのは、0 件が返った時だけ', () => {
  const before = list([best(5), tweet(10)]);
  assert.equal(appendOlder(before, [tweet(5)]).hasMore, true);
  const end = appendOlder(before, []);
  assert.equal(end.hasMore, false);
  assert.equal(end.tweets, before.tweets);
});

test('oldestIdOf: 一番下ではなく、一番古い投稿から続きを取る', () => {
  assert.equal(oldestIdOf([tweet(40), tweet(10), reply(30), reply(20)]), '10');
});

test('oldestIdOf: ベストポストと、前のベストポストは、続きを取る起点にしない', () => {
  assert.equal(oldestIdOf([best(5), tweet(20), tweet(10)]), '10');
  const { tweets } = prependNewer(list([best(5), tweet(20)]), [best(6), tweet(30)], 4);
  assert.deepEqual(tweets.map((t) => t.id), ['6', '30', '5', '20']);
  assert.equal(oldestIdOf(tweets.slice(0, 3)), '30');
  assert.equal(oldestIdOf([best(5)]), undefined);
});
