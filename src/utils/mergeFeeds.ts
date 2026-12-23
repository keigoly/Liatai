// src/utils/mergeFeeds.ts
// 投稿の一覧を合わせる純粋関数（Yahoo! と X の合流・X の新着の差し込み）

import type { Tweet, XFeed } from '../types/index';

/**
 * 投稿の新しい順。Yahoo! も X も投稿 ID は X の ID（発行順に増える数字）なので、
 * 同じ時刻の投稿は ID で前後を決める。ID が数字でないもの（Yahoo! の予備の読み取り）は時刻だけで比べる。
 */
export const compareNewest = (a: Tweet, b: Tweet): number => {
  if (a.createdAt !== b.createdAt) return b.createdAt - a.createdAt;
  if (!/^\d+$/.test(a.id) || !/^\d+$/.test(b.id) || a.id === b.id) return 0;
  if (a.id.length !== b.id.length) return b.id.length - a.id.length;
  return a.id < b.id ? 1 : -1;
};

/**
 * 新しい順の 1 本の一覧にまとめる。同じ投稿は 1 つにし、X から取った方を残す
 * （件数・リンク・画像の情報が揃っているため）。ベストポストは先頭に置く。
 * 入れ替わって 2 つある時は、前（後ろにある方）をふつうの投稿に戻す。
 */
export const mergeChronological = (...lists: Tweet[][]): Tweet[] => {
  const byId = new Map<string, Tweet>();
  let best: Tweet | null = null;
  for (const post of lists.flat()) {
    if (post.isBest && !best) {
      best = post;
      continue;
    }
    const tweet = post.isBest ? { ...post, isBest: false } : post;
    const known = byId.get(tweet.id);
    if (!known || (!known.x && tweet.x)) byId.set(tweet.id, tweet);
  }
  if (best) byId.delete(best.id);
  const rest = [...byId.values()].sort(compareNewest);
  return best ? [best, ...rest] : rest;
};

/** 最初に取った分から X の一覧を作る。 */
export const startXFeed = (posts: Tweet[], hasMore: boolean): XFeed => ({
  posts,
  pending: [],
  pendingReplaces: false,
  hasMore,
});

const withoutKnown = (incoming: Tweet[], known: Tweet[]): Tweet[] => {
  const ids = new Set(known.map((t) => t.id));
  return incoming.filter((t) => !ids.has(t.id));
};

/** 新着を上に足す。上限を超えた古い分は落とし、「もっと見る」で取り直せるようにする。 */
const prepend = (fresh: Tweet[], feed: XFeed, max: number): XFeed => {
  const all = [...fresh, ...feed.posts];
  return startXFeed(all.slice(0, max), feed.hasMore || all.length > max);
};

/** 溜めてあった新着を一覧に出す（「最新のポストへ」）。 */
export const mergePendingX = (feed: XFeed, max: number): XFeed => {
  if (feed.pending.length === 0) return feed;
  return feed.pendingReplaces ? startXFeed(feed.pending, true) : prepend(feed.pending, feed, max);
};

/**
 * X の新着を受け取る。X は 1 回に 10 件ずつしか取らないので、前回との間に取り切れなかった投稿が
 * 残ることがある（hasGap）。黙って繋げると途中が抜けた一覧になるため、その時は新着だけの一覧に
 * 入れ替え、続きは「もっと見る」で取れるようにする。
 * スクロール中は読んでいる場所を動かさず、「最新のポストへ」を押すまで溜めておく。
 */
export const receiveNewX = (
  feed: XFeed,
  incoming: Tweet[],
  { hasGap, isScrolled, max }: { hasGap: boolean; isScrolled: boolean; max: number },
): XFeed => {
  const fresh = withoutKnown(incoming, [...feed.pending, ...feed.posts]);
  if (fresh.length === 0) return feed;
  if (hasGap) return isScrolled ? { ...feed, pending: incoming, pendingReplaces: true } : startXFeed(incoming, true);
  if (isScrolled) return { ...feed, pending: [...fresh, ...feed.pending].slice(0, max) };
  // 先頭に戻った後に届いた時は、溜めてあった分も一緒に出す
  return prepend(fresh, mergePendingX(feed, max), max);
};

/** 「もっと見る」で取った続きを後ろに足す。 */
export const appendOlderX = (feed: XFeed, older: Tweet[], hasMore: boolean): XFeed => ({
  ...feed,
  posts: [...feed.posts, ...withoutKnown(older, feed.posts)],
  hasMore,
});
