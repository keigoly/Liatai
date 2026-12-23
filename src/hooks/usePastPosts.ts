// src/hooks/usePastPosts.ts
// 過去のポスト（検索ワードと期間で決まる一覧）の取得。
// 新着の自動更新は useTweets が行う。こちらは、決めた期間の投稿を新しい順に下へ足していくだけ

import { useCallback, useEffect, useRef, useState } from 'react';
import { PAST, REALTIME_TIMEOUT_MS } from '../constants/index';
import { fetchPastTweets } from '../services/realtimeService';
import type { PostPeriod } from '../types/index';
import { appendPast, EMPTY_PAST, oldestPastId, type PastList } from '../utils/pastList';

export interface PastPostsState {
  list: PastList;
  /** idle は、頼まれた件数か、期間の終わりまで読み込んだ所（途中で止めた時も）。 */
  status: 'loading' | 'idle' | 'failed';
  /** 続きを count 件まで足す。取れなくなった後に呼べば、その続きから取る。 */
  loadMore: (count: number) => void;
  stop: () => void;
}

interface UsePastPostsProps {
  keyword: string;
  period: PostPeriod;
  /** 取りに行ってよい。画面が隠れると false になり、読み込みも止める。 */
  isReady: boolean;
}

/** 検索ワードや期間を変える時は、使う部品ごと作り直す（key を変える）。 */
export function usePastPosts({ keyword, period, isReady }: UsePastPostsProps): PastPostsState {
  const [list, setList] = useState<PastList>(EMPTY_PAST);
  const [status, setStatus] = useState<PastPostsState['status']>('loading');
  const latest = useRef(EMPTY_PAST);
  // 何回目の読み込みか。止めた後に、その続きが遅れて届いても混ぜない
  const loadSeq = useRef(0);

  const load = useCallback(async (count: number) => {
    const seq = ++loadSeq.current;
    const goal = latest.current.count + count;
    try {
      do {
        // Yahoo! は 1 回に 10 件ずつしか返さない。1 本ずつ、詰めすぎずに続けて取り、届いた分から出す
        const [{ tweets, left }] = await Promise.all([
          fetchPastTweets(keyword, period, oldestPastId(latest.current), AbortSignal.timeout(REALTIME_TIMEOUT_MS)),
          new Promise((resolve) => setTimeout(resolve, PAST.REQUEST_SPACING_MS)),
        ]);
        if (seq !== loadSeq.current) return;
        latest.current = appendPast(latest.current, tweets, left);
        setList(latest.current);
      } while (latest.current.left > 0 && latest.current.count < goal);
      setStatus('idle');
    } catch (error) {
      if (seq !== loadSeq.current) return;
      console.error('Failed to load past posts:', error);
      setStatus('failed');
    }
  }, [keyword, period]);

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

  return { list, status, loadMore, stop };
}
