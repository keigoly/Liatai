// src/hooks/useYahooTrends.ts
// Yahoo!リアルタイム検索のトレンド。どの画面でも中身は同じなので、1 回だけ取って全画面で使う

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TRENDS_STALE_MS } from '../constants/index';
import { fetchRealtimeTrends, fetchTrendRanking } from '../services/realtimeService';
import type { LoadedPosts, RailArea, TrendResult } from '../types/index';
import { joinTrends, keepRecent, NO_TRENDS } from '../utils/trends';

export interface YahooTrendsState extends TrendResult {
  /** 人気ポスト。 */
  popular: LoadedPosts;
  /** 電車の遅延。まだ取れていない時と、読み取れなかった時は無い。 */
  railDelays?: RailArea[];
  /** 人気ポストと電車の遅延を取れた時刻（ミリ秒）。まだなら 0。 */
  pageAt: number;
  isLoading: boolean;
  /** いますぐ取り直す。 */
  load: () => void;
}

interface UseYahooTrendsProps {
  /** どれかの画面で、ランキング・人気ポスト・電車の遅延のどれかを表示しているか。表示していない間は取りに行かない。 */
  isActive: boolean;
  /** 自動更新の間隔（ミリ秒）。0 = しない。 */
  refreshMs: number;
  /** 何位まで出すか。 */
  count: number;
}

export function useYahooTrends({ isActive, refreshMs, count }: UseYahooTrendsProps): YahooTrendsState {
  const [page, setPage] = useState(NO_TRENDS);       // 1〜20 位・人気ポスト・電車の遅延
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
        loadedAt.current = Date.now();
        setPage({ ...result, at: loadedAt.current });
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
      if (hasPage && !hasRanking) setRanking((previous) => keepRecent(previous, now));
      if (hasRanking && !hasPage) setPage((previous) => keepRecent(previous, now));
    });
  }, []);

  const trends = useMemo((): TrendResult => {
    const { updateTime, items } = joinTrends(page, ranking);
    return { updateTime, items: items.slice(0, count) };
  }, [page, ranking, count]);
  const popular = useMemo((): LoadedPosts => ({ posts: page.popularPosts, at: page.at }), [page]);

  // 表示し始めた時に、まだ無いか古くなっていれば取る
  useEffect(() => {
    if (!isActive || Date.now() - loadedAt.current < TRENDS_STALE_MS) return;
    const timer = window.setTimeout(load, 0);
    return () => window.clearTimeout(timer);
  }, [isActive, load]);

  useEffect(() => {
    if (!isActive || refreshMs <= 0) return;
    const timer = window.setInterval(load, refreshMs);
    return () => window.clearInterval(timer);
  }, [isActive, refreshMs, load]);

  return { ...trends, popular, railDelays: page.railDelays, pageAt: page.at, isLoading, load };
}
