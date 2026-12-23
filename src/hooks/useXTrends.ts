// src/hooks/useXTrends.ts
// X の日本のトレンド

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { clearXTrendsCache, fetchXTrends, type XTrends } from '../services/xService';
import type { TrendItem, XFailure } from '../types/index';
import { canAutoRefreshX } from '../utils/xApi';
import type { XAccess } from './useXAccess';

export interface XTrendsState {
  items: TrendItem[];
  /** 取った時刻（ミリ秒）。まだなら null。 */
  updatedAt: number | null;
  /** 応答を待っている（一覧が出ている時の更新も含む）。 */
  isLoading: boolean;
  failure: XFailure | null;
  /** いますぐ取り直す。 */
  refresh: () => void;
}

interface UseXTrendsProps {
  /** X のトレンドを表示しているか。表示していない間は取りに行かない。 */
  isActive: boolean;
  access: XAccess;
  /** 自動更新の間隔（ミリ秒）。0 = しない。 */
  refreshMs: number;
}

const NO_ITEMS: TrendItem[] = [];

export function useXTrends({ isActive, access, refreshMs }: UseXTrendsProps): XTrendsState {
  const { token, isChecking } = access;
  const [attempt, setAttempt] = useState(0);
  const [trends, setTrends] = useState<XTrends | null>(null);
  // 最後に応答が返った取得（どの鍵の・何回目か）と、その失敗の理由
  const [settled, setSettled] = useState<{ token: string; attempt: number; failure: XFailure | null } | null>(null);

  const canLoad = isActive && token !== null;
  useEffect(() => {
    if (!canLoad || !token) return;
    let alive = true;
    // タブを行き来しただけの時は、10 分以内に取ったものがそのまま返る
    fetchXTrends(token).then((result) => {
      if (!alive) return;
      if (result.ok) setTrends(result.value);
      setSettled({ token, attempt, failure: result.ok ? null : result.failure });
    });
    return () => {
      alive = false;
    };
  }, [canLoad, token, attempt]);

  const refresh = useCallback(() => {
    clearXTrendsCache();
    setAttempt((n) => n + 1);
  }, []);

  const isWaiting = canLoad && (settled?.token !== token || settled?.attempt !== attempt);
  const failure = isWaiting ? null : (settled?.failure ?? null);

  const latestFailure = useRef(failure);
  useLayoutEffect(() => {
    latestFailure.current = failure;
  });
  useEffect(() => {
    if (!canLoad || refreshMs <= 0) return;
    // 手元のものが 10 分以内なら取り直さない（X 側の集計も最大 10 分ほど遅れるため）
    const timer = window.setInterval(() => {
      if (!document.hidden && canAutoRefreshX(latestFailure.current, Date.now())) setAttempt((n) => n + 1);
    }, refreshMs);
    return () => window.clearInterval(timer);
  }, [canLoad, refreshMs]);

  return {
    items: trends?.items ?? NO_ITEMS,
    updatedAt: trends?.at ?? null,
    isLoading: isWaiting || (isActive && isChecking),
    failure,
    refresh,
  };
}
