// src/utils/pastList.ts
// 過去のポストの一覧に、届いた分を下へ足す純粋関数

import { PAST } from '../constants/index.ts';
import type { Tweet } from '../types/index';
import { withoutKnown } from './tweetList.ts';

export interface PastList {
  /** 新しい順。束に分けておき、いっぱいになった束は作り直さない（足した束だけを描き直せば済むように）。 */
  blocks: Tweet[][];
  /** 読み込んだ件数。 */
  count: number;
  /** 期間の中で、まだ読み込んでいない件数。 */
  left: number;
}

export const EMPTY_PAST: PastList = { blocks: [], count: 0, left: 0 };

/** 届いた分を足す。left は、その後に残っている件数。1 件も増えない時は、そこで終わりとみなす（同じ所を取り続けないように）。 */
export const appendPast = (list: PastList, posts: Tweet[], left: number): PastList => {
  const fresh = withoutKnown(posts, list.blocks.flat());
  if (fresh.length === 0) return { ...list, left: 0 };
  const last = list.blocks.at(-1) ?? [];
  const isFull = last.length >= PAST.BLOCK_SIZE;
  const blocks = isFull ? [...list.blocks] : list.blocks.slice(0, -1);
  const rest = isFull ? fresh : [...last, ...fresh];
  for (let i = 0; i < rest.length; i += PAST.BLOCK_SIZE) blocks.push(rest.slice(i, i + PAST.BLOCK_SIZE));
  return { blocks, count: list.count + fresh.length, left: Math.max(0, left) };
};

/** 続きを取る起点（一番下の投稿）。 */
export const oldestPast = ({ blocks }: PastList): Tweet | undefined => blocks.at(-1)?.at(-1);
