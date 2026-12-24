// src/utils/trends.ts
// トレンドの 2 つの一覧を、1 つにつなぐ純粋関数

import { TRENDS_KEEP_MS } from '../constants/index.ts';
import type { TrendPage, TrendResult } from '../types/index';

/** 取れた時刻（ミリ秒）を付けた一覧 */
export interface LoadedTrends extends TrendPage {
  at: number;
}

/** まだ一度も取れていない一覧 */
export const NO_TRENDS: LoadedTrends = { updateTime: '', items: [], at: 0 };

/** 片方だけ取り直せなかった時に使う、前に取れた分。古くなり過ぎていたら、いまの順位のように見えてしまうので使わない。 */
export const keepRecent = (previous: LoadedTrends, now: number): LoadedTrends => (
  now - previous.at > TRENDS_KEEP_MS ? NO_TRENDS : previous
);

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
