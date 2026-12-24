// src/utils/trends.ts
// 取れたトレンドを、前の分と重ねたり、つないだりする純粋関数

import { TRENDS_KEEP_MS } from '../constants/index.ts';
import type { LoadedPage, LoadedTrends, TrendPage, TrendResult } from '../types/index';

/** まだ一度も取れていない一覧 */
export const NO_TRENDS: LoadedTrends = { updateTime: '', items: [], at: 0 };
export const NO_PAGE: LoadedPage = { top: NO_TRENDS, popular: { at: 0 }, rail: { at: 0 } };

/** 一部だけ取り直せなかった時に使う、前に取れた分。古くなり過ぎていたら、いまの物のように見えてしまうので、none にする。 */
export const keepRecent = <T extends { at: number }>(previous: T, none: T, now: number): T => (
  now - previous.at > TRENDS_KEEP_MS ? none : previous
);

/** 取り直したページを重ねる。読めなかった部分は、前に取れた分を残す。 */
export const renewPage = (previous: LoadedPage, { updateTime, items, popularPosts, railDelays }: TrendPage, now: number): LoadedPage => ({
  top: items.length > 0 ? { updateTime, items, at: now } : keepRecent(previous.top, NO_PAGE.top, now),
  popular: popularPosts ? { posts: popularPosts, at: now } : keepRecent(previous.popular, NO_PAGE.popular, now),
  rail: railDelays ? { areas: railDelays, at: now } : keepRecent(previous.rail, NO_PAGE.rail, now),
});

/**
 * 上下の印が付く一覧（20 位まで）はそのまま使い、その下に、100 位までの一覧の続きを足す。
 * 2 つを取った時刻がずれて順位が違っていても、同じ語は 2 度出さず、順位は上から順に振る。
 */
export const joinTrends = (page: TrendResult, ranking: TrendResult): TrendResult => {
  const known = new Set(page.items.map((item) => item.keyword));
  const rest = ranking.items.filter((item) => !known.has(item.keyword));
  return {
    updateTime: (page.items.length > 0 ? page : ranking).updateTime,
    items: [...page.items, ...rest].map((item, i) => ({ ...item, rank: i + 1 })),
  };
};

/** 路線のポストを探す語。区間や種別のかっこは外す（検索では、丸かっこが「または」の意味になる）。 */
export const railSearchWord = (line: string): string => line.replace(/[([（［].*$/, '').trim() || line;
