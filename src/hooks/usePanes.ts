// src/hooks/usePanes.ts
// 横に並べた画面の中身（それぞれ何を見ているか）と数、その保存。どの幅で並べるかは usePaneLayout が決める

import { useCallback, useEffect, useState } from 'react';
import { PANES, STORAGE_KEYS } from '../constants/index';
import type { SourceMode } from '../types/index';
import { addPane, hidePanes, openWithSearch, removePane, restorePanes, toSavedPanes, updatePane, type PanePatch, type PaneRow } from '../utils/panes';
import { loadStorage, saveStorage } from '../utils/storage';

export interface InitialSearch {
  keyword: string;
  source: SourceMode | null;
}

export interface PanesState extends PaneRow {
  /** 取得を始めてよい数。開いてから枠に入る数が分かるまでは、左端の 1 つだけ（入らない画面で、X の費用がかからないように）。 */
  activeCount: number;
  update: (id: string, patch: PanePatch) => void;
  /** もう 1 つ出す。 */
  add: () => void;
  /** 閉じる。 */
  remove: (id: string) => void;
  /** 枠に入る数を受け取り、入りきらない画面を隠す。 */
  fit: (fitCount: number) => void;
}

interface UsePanesProps {
  /** 開いてすぐ左端の画面で検索する語（新しいウィンドウで開いた時）。 */
  initialSearch: InitialSearch | null;
  /** 他の画面に埋め込まれている時。画面は 1 つだけで、並びの保存もしない。 */
  isEmbedded: boolean;
}

export function usePanes({ initialSearch, isEmbedded }: UsePanesProps): PanesState {
  const [row, setRow] = useState<PaneRow>(() => {
    const restored = restorePanes(isEmbedded ? [] : loadStorage<unknown>(STORAGE_KEYS.PANES, []), PANES.MAX);
    return initialSearch ? openWithSearch(restored, initialSearch.keyword, initialSearch.source) : restored;
  });
  const [isFitted, setIsFitted] = useState(false);

  useEffect(() => {
    if (!isEmbedded) saveStorage(STORAGE_KEYS.PANES, toSavedPanes(row));
  }, [row, isEmbedded]);

  const update = useCallback((id: string, patch: PanePatch) => setRow((current) => updatePane(current, id, patch)), []);
  const add = useCallback(() => {
    const id = crypto.randomUUID();
    setRow((current) => addPane(current, id, PANES.MAX));
  }, []);
  const remove = useCallback((id: string) => setRow((current) => removePane(current, id)), []);
  const fit = useCallback((fitCount: number) => {
    setIsFitted(true);
    setRow((current) => hidePanes(current, fitCount));
  }, []);

  return { ...row, activeCount: isFitted ? row.count : 1, update, add, remove, fit };
}
