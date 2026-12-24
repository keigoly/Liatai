// src/utils/tweetList.ts
// Yahoo! の検索結果の一覧に、新着を上へ、「もっと見る」の続きを下へ足す純粋関数

import type { Tweet, TweetList } from '../types/index';

/** 一覧にすでにある投稿と、中で重なっている投稿（後の方）を除く。 */
export const withoutKnown = (incoming: Tweet[], known: Tweet[]): Tweet[] => {
  const ids = new Set(known.map((t) => t.id));
  return incoming.filter((t) => {
    if (ids.has(t.id)) return false;
    ids.add(t.id);
    return true;
  });
};

/** 時刻の順に並んでいる。ベストポスト（前のものも）は、何時間も前のことがある。 */
const isInOrder = (t: Tweet): boolean => !t.isBest && !t.wasBest;

/** 新しい順の比べ方。同じ秒の投稿は、番号の大きい方が新しい。 */
const byNewest = (a: Tweet, b: Tweet): number => b.createdAt - a.createdAt || Number(a.id < b.id) - Number(a.id > b.id);

/**
 * 新しい方から max 件だけ残す（並びは変えない）。返信は後ろに並ぶので、一覧の後ろから落とすと、新しい返信が古い投稿より先に消える。
 * ベストポストは時刻で選ばず、すぐ上の投稿と同じ新しさとみなす（一番上なら必ず残る）。
 */
export const newestOf = (tweets: Tweet[], max: number): Tweet[] => {
  if (tweets.length <= max) return tweets;
  const ranks = new Map(tweets.filter(isInOrder).sort(byNewest).map((t, i) => [t, i]));
  let rank = -1;
  const ranked = tweets.map((t) => ({ t, rank: (rank = ranks.get(t) ?? rank) })).sort((a, b) => a.rank - b.rank);
  const kept = new Set(ranked.slice(0, max).map(({ t }) => t));
  return tweets.filter((t) => kept.has(t));
};

const demoteBest = (t: Tweet): Tweet => (t.isBest ? { ...t, isBest: false, wasBest: true } : t);

/**
 * 新着（出す順）を上に足す。max 件を超えた古い分は落とし、「もっと見る」で取り直せるようにする。
 * 新着にベストポストがあれば、前のベストポストはふつうの投稿に戻す。
 */
export const prependNewer = (list: TweetList, newer: Tweet[], max: number): TweetList => {
  const best = newer.find((t) => t.isBest);
  const shown = best ? list.tweets.filter((t) => t.id !== best.id).map(demoteBest) : list.tweets;
  const fresh = withoutKnown(newer, shown).map((t) => (t === best ? t : demoteBest(t)));
  if (fresh.length === 0) return list;
  const tweets = [...fresh, ...shown];
  return { tweets: newestOf(tweets, max), hasMore: list.hasMore || tweets.length > max };
};

/**
 * 前の一覧と繋がらない新着（出す順）で、一覧を作り直す。前の分を下に残すと、途中が黙って抜けた一覧になり、「もっと見る」でも埋まらない。
 * ベストポストだけは、新着に無ければ前のものを残す。
 */
export const restartFrom = (list: TweetList, newer: Tweet[], max: number): TweetList => {
  const best = newer.find((t) => t.isBest) ?? list.tweets.find((t) => t.isBest);
  const top = best ? [best] : [];
  return { tweets: newestOf([...top, ...withoutKnown(newer, top).map(demoteBest)], max), hasMore: true };
};

/** 「もっと見る」で取った続きを下に足す。0 件なら、これより古い投稿は無い。 */
export const appendOlder = (list: TweetList, older: Tweet[]): TweetList =>
  older.length === 0
    ? { ...list, hasMore: false }
    : { ...list, tweets: [...list.tweets, ...withoutKnown(older, list.tweets)] };

/** 続きを取る起点 = 一番古い投稿。返信は後ろに並ぶので、一番下とは限らない。ベストポストを起点にすると、間が抜ける。 */
export const oldestIdOf = (tweets: Tweet[]): string | undefined => tweets.filter(isInOrder).sort(byNewest).at(-1)?.id;
