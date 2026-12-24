// src/hooks/useYahooTrends.ts
// Yahoo!リアルタイム検索のトレンド。どの画面でも中身は同じなので、1 回だけ取って全画面で使う

import { useCallback, useEffect, useRef, useState } from 'react';
import { TRENDS_STALE_MS } from '../constants/index';
import { fetchRealtimeTrends } from '../services/realtimeService';
import type { TrendResult } from '../types/index';

export interface YahooTrendsState extends TrendResult {
  isLoading: boolean;
  /** いますぐ取り直す。 */
  load: () => void;
}

interface UseYahooTrendsProps {
  /** どれかの画面で Yahoo! のトレンドを表示しているか。表示していない間は取りに行かない。 */
  isActive: boolean;
  /** 自動更新の間隔（ミリ秒）。0 = しない。 */
  refreshMs: number;
}

const MAX_TRENDS = 50;

export function useYahooTrends({ isActive, refreshMs }: UseYahooTrendsProps): YahooTrendsState {
  const [trends, setTrends] = useState<TrendResult>({ updateTime: '', items: [] });
  const [isLoading, setIsLoading] = useState(true);
  const isRequesting = useRef(false);
  const loadedAt = useRef(0);

  const load = useCallback(() => {
    // 待っている間に別の画面から頼まれても、要求を重ねない
    if (isRequesting.current) return;
    isRequesting.current = true;
    setIsLoading(true);
    // 失敗した時は reject せず、0 件で返る
    fetchRealtimeTrends().then((result) => {
      isRequesting.current = false;
      setIsLoading(false);
      // 取れなかった時は、表示中のトレンドを残す
      if (result.items.length === 0) return;
      loadedAt.current = Date.now();
      setTrends({ ...result, items: result.items.slice(0, MAX_TRENDS) });
    });
  }, []);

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

  return { ...trends, isLoading, load };
}
