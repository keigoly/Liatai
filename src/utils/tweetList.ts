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

/** 新しい方から max 件だけ残す。並べた後の一覧を後ろから落とすと、後ろに並ぶ返信ばかりが先に落ちる。 */
export const newestOf = (tweets: Tweet[], max: number): Tweet[] =>
  tweets.length <= max ? tweets : [...tweets].sort((a, b) => b.createdAt - a.createdAt).slice(0, max);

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
  return { tweets: tweets.slice(0, max), hasMore: list.hasMore || tweets.length > max };
};

/** 「もっと見る」で取った続きを下に足す。0 件なら、これより古い投稿は無い。 */
export const appendOlder = (list: TweetList, older: Tweet[]): TweetList =>
  older.length === 0
    ? { ...list, hasMore: false }
    : { ...list, tweets: [...list.tweets, ...withoutKnown(older, list.tweets)] };

/** 続きを取る起点。ベストポストは時刻の順に並んでいない（何時間も前のことがある）ので、起点にすると間が抜ける。 */
export const oldestIdOf = (tweets: Tweet[]): string | undefined => tweets.filter((t) => !t.isBest && !t.wasBest).at(-1)?.id;
