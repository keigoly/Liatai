// src/hooks/useYahooTrends.ts
// Yahoo!リアルタイム検索のトレンド。どの画面でも中身は同じなので、1 回だけ取って全画面で使う

import { useCallback, useMemo, useRef, useState } from 'react';
import { fetchRealtimeTrends, fetchTrendRanking } from '../services/realtimeService';
import type { AutoLoad, LoadedPosts, LoadedRail, TrendResult } from '../types/index';
import { joinTrends, keepRecent, NO_PAGE, NO_TRENDS, renewPage } from '../utils/trends';
import { useAutoLoad } from './useAutoLoad';

export interface YahooTrendsState extends TrendResult {
  /** 人気ポスト。 */
  popular: LoadedPosts;
  /** 電車の遅延。 */
  rail: LoadedRail;
  isLoading: boolean;
  /** いますぐ取り直す。 */
  load: () => void;
}

/** count は、ランキングを何位まで出すか。 */
export function useYahooTrends(count: number, auto: AutoLoad): YahooTrendsState {
  const [page, setPage] = useState(NO_PAGE);         // 1〜20 位・人気ポスト・電車の遅延
  const [ranking, setRanking] = useState(NO_TRENDS); // 1〜100 位（21 位から下に使う）
  const [isLoading, setIsLoading] = useState(true);
  const isRequesting = useRef(false);
  const loadedAt = useRef(0);

  const load = useCallback(() => {
    // 待っている間に別の画面から頼まれても、要求を重ねない
    if (isRequesting.current) return;
    isRequesting.current = true;
    setIsLoading(true);
    // どちらも、失敗した時は reject せず、0 件で返る。
    // 1〜20 位は、続きを待たずに出す。続きは、必ずその後で足す（先に出すと、上下の印が後から付いて、並び直したように見える）
    const first = fetchRealtimeTrends().then((result) => {
      const isLoaded = result.items.length > 0 || !!result.popularPosts || !!result.railDelays;
      if (isLoaded) {
        const now = Date.now();
        loadedAt.current = now;
        setPage((previous) => renewPage(previous, result, now));
      }
      return isLoaded;
    });
    Promise.all([first, fetchTrendRanking()]).then(([hasPage, result]) => {
      const now = Date.now();
      const hasRanking = result.items.length > 0;
      isRequesting.current = false;
      setIsLoading(false);
      if (hasRanking) setRanking({ ...result, at: now });
      // 片方だけ取れなかった時は、その分だけ前の物を残す。どちらも取れなかった時は、表示中のまま何も変えない
      if (hasPage && !hasRanking) setRanking((previous) => keepRecent(previous, NO_TRENDS, now));
      if (hasRanking && !hasPage) setPage((previous) => renewPage(previous, NO_TRENDS, now));
    });
  }, []);

  const trends = useMemo((): TrendResult => {
    const { updateTime, items } = joinTrends(page.top, ranking);
    return { updateTime, items: items.slice(0, count) };
  }, [page.top, ranking, count]);

  useAutoLoad(load, loadedAt, auto);
  return { ...trends, popular: page.popular, rail: page.rail, isLoading, load };
}
