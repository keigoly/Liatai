// src/hooks/usePastPosts.ts
// 過去のポスト（検索ワードと期間で決まる一覧）の取得。
// 新着の自動更新は useTweets が行う。こちらは、決めた期間の投稿を新しい順に下へ足していくだけ。
// Yahoo! でさかのぼれる日数より前は、このデバイスに保存したポスト（postLog）から出す

import { useCallback, useEffect, useRef, useState } from 'react';
import { PAST, REALTIME_TIMEOUT_MS } from '../constants/index';
import { logPosts, readLog } from '../lib/postLog';
import { fetchPastTweets } from '../services/realtimeService';
import type { PostPeriod, Tweet } from '../types/index';
import { appendPast, EMPTY_PAST, oldestPast, type PastList } from '../utils/pastList';
import { isBeyondReach } from '../utils/period';

export interface PastPostsState {
  list: PastList;
  /** idle は、頼まれた件数か、期間の終わりまで読み込んだ所（途中で止めた時も）。 */
  status: 'loading' | 'idle' | 'failed';
  /** このデバイスに保存したポストを出している。 */
  isSaved: boolean;
  /** 続きを count 件まで足す。取れなくなった後に呼べば、その続きから取る。 */
  loadMore: (count: number) => void;
  stop: () => void;
}

interface UsePastPostsProps {
  keyword: string;
  period: PostPeriod;
  /** 取りに行ってよい。画面が隠れると false になり、読み込みも止める。 */
  isReady: boolean;
  /** 設定が「保存する」になっている。 */
  savesPosts: boolean;
}

/** 検索ワードや期間を変える時は、使う部品ごと作り直す（key を変える）。 */
export function usePastPosts({ keyword, period, isReady, savesPosts }: UsePastPostsProps): PastPostsState {
  const [list, setList] = useState<PastList>(EMPTY_PAST);
  const [status, setStatus] = useState<PastPostsState['status']>('loading');
  const [isSaved] = useState(() => isBeyondReach(period, Date.now()));
  const latest = useRef(EMPTY_PAST);
  // 何回目の読み込みか。止めた後に、その続きが遅れて届いても混ぜない
  const loadSeq = useRef(0);

  /** 続きを 1 回分取る。Yahoo! は 1 回に 10 件ずつしか返さない。詰めすぎずに続けて取り、届いた分から出す。 */
  const fetchNext = useCallback(async (after?: Tweet) => {
    const [page] = await Promise.all([
      fetchPastTweets(keyword, period, after?.id ?? '', AbortSignal.timeout(REALTIME_TIMEOUT_MS)),
      new Promise((resolve) => setTimeout(resolve, PAST.REQUEST_SPACING_MS)),
    ]);
    return page;
  }, [keyword, period]);

  const load = useCallback(async (count: number) => {
    const seq = ++loadSeq.current;
    const goal = latest.current.count + count;
    try {
      do {
        const after = oldestPast(latest.current);
        const { tweets, left } = isSaved ? await readLog(keyword, period, after, count) : await fetchNext(after);
        if (seq !== loadSeq.current) return;
        if (!isSaved) void logPosts(keyword, tweets);
        latest.current = appendPast(latest.current, tweets, left);
        setList(latest.current);
      } while (latest.current.left > 0 && latest.current.count < goal);
      setStatus('idle');
    } catch (error) {
      if (seq !== loadSeq.current) return;
      console.error('Failed to load past posts:', error);
      setStatus('failed');
    }
  }, [keyword, period, isSaved, fetchNext]);

  const loadMore = useCallback((count: number) => {
    setStatus('loading');
    void load(count);
  }, [load]);

  const stop = useCallback(() => {
    loadSeq.current++;
    // まだ 1 件も無ければ、次に出てきた時に取り直す
    setStatus(latest.current.count > 0 ? 'idle' : 'loading');
  }, []);

  useEffect(() => {
    if (!isReady) return;
    if (latest.current.count === 0) void load(PAST.FIRST_COUNT);
    return stop;
  }, [isReady, load, stop]);

  // 「保存する」を選んだ時に、もう受け取っている分も保存する（この後の分は、届くたびに保存する）
  useEffect(() => {
    if (savesPosts && !isSaved) void logPosts(keyword, latest.current.blocks.flat());
  }, [savesPosts, isSaved, keyword]);

  return { list, status, isSaved, loadMore, stop };
}
