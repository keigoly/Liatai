// src/hooks/useAutoLoad.ts
// 表示している間だけ、取りに行く

import { useEffect, type RefObject } from 'react';
import { TRENDS_STALE_MS } from '../constants/index';

export interface AutoLoad {
  /** どれかの画面で表示しているか。表示していない間は取りに行かない。 */
  isActive: boolean;
  /** 自動更新の間隔（ミリ秒）。0 = しない。 */
  refreshMs: number;
}

/** loadedAt は、前に取れた時刻（ミリ秒）。まだなら 0。 */
export function useAutoLoad(load: () => void, loadedAt: RefObject<number>, { isActive, refreshMs }: AutoLoad): void {
  // 表示し始めた時に、まだ無いか古くなっていれば取る
  useEffect(() => {
    if (!isActive || Date.now() - loadedAt.current < TRENDS_STALE_MS) return;
    const timer = window.setTimeout(load, 0);
    return () => window.clearTimeout(timer);
  }, [isActive, load, loadedAt]);

  useEffect(() => {
    if (!isActive || refreshMs <= 0) return;
    const timer = window.setInterval(load, refreshMs);
    return () => window.clearInterval(timer);
  }, [isActive, refreshMs, load]);
}
