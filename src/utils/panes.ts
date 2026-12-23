// src/utils/panes.ts
// 画面（横に並べる、同じ画面の 1 つ分）の並びを扱う純粋関数

import type { PaneState, SourceMode, TrendSource } from '../types/index';

export const isSourceMode = (value: unknown): value is SourceMode => value === 'yahoo' || value === 'x' || value === 'both';
export const isTrendSource = (value: unknown): value is TrendSource => value === 'yahoo' || value === 'x';

/** 開いたばかりの画面。拡張機能を開いた時と同じく、トレンドから始める。 */
export const newPane = (id: string): PaneState => ({
  id, view: 'home', homeTab: 'trends', keyword: '', searchSource: 'yahoo', trendSource: 'yahoo', onceSource: null,
});

/** 横に並んだ画面の全部。 */
export interface PaneRow {
  /** 左から順。必ず 1 つ以上ある。 */
  panes: PaneState[];
  /** 左から何個を出しているか。残りは、幅が足りずに隠れている。 */
  count: number;
}

/** いまの検索に使っている取得元。 */
export const sourceOf = (pane: PaneState): SourceMode => pane.onceSource ?? pane.searchSource;

// ========== 保存と復元 ==========

export type SavedPane = Pick<PaneState, 'keyword' | 'searchSource' | 'trendSource' | 'onceSource'> & { isHidden?: true };

/**
 * 保存する形。検索を見ていない画面は、次に開いた時もトレンドから始まる。
 * 1 つだけで使っている間は、並べる機能が入る前と同じく、見ている検索も残さない。
 */
export const toSavedPanes = ({ panes, count }: PaneRow): SavedPane[] =>
  panes.map(({ view, keyword, searchSource, trendSource, onceSource }, index) => {
    const isKept = view === 'search' && (index > 0 || count > 1);
    return {
      keyword: isKept ? keyword : '', searchSource, trendSource, onceSource: isKept ? onceSource : null,
      ...(index >= count && { isHidden: true }),
    };
  });

const restorePane = (saved: Record<string, unknown>, index: number): PaneState => {
  const keyword = typeof saved.keyword === 'string' ? saved.keyword.trim() : '';
  return {
    ...newPane(`pane-${index + 1}`),
    view: keyword ? 'search' : 'home',
    keyword,
    searchSource: isSourceMode(saved.searchSource) ? saved.searchSource : 'yahoo',
    trendSource: isTrendSource(saved.trendSource) ? saved.trendSource : 'yahoo',
    onceSource: keyword && isSourceMode(saved.onceSource) ? saved.onceSource : null,
  };
};

/** 保存してあった並びに戻す。何も無い時は 1 つから始める。手で書き換えられた値が入っていても壊れないようにする。 */
export const restorePanes = (value: unknown, max: number): PaneRow => {
  const items = (Array.isArray(value) ? value : []).filter((item) => typeof item === 'object' && item !== null).slice(0, max);
  const saved = items.length > 0 ? items : [{}];
  return { panes: saved.map(restorePane), count: Math.max(1, saved.filter(({ isHidden }) => isHidden !== true).length) };
};

// ========== 並びの操作 ==========

export type PanePatch = Partial<Omit<PaneState, 'id'>>;

export const updatePane = ({ panes, count }: PaneRow, id: string, patch: PanePatch): PaneRow =>
  ({ panes: panes.map((pane) => (pane.id === id ? { ...pane, ...patch } : pane)), count });

/** 左端の画面を検索から始める（新しいウィンドウで開いた時など）。 */
export const openWithSearch = (row: PaneRow, keyword: string, source: SourceMode | null): PaneRow =>
  updatePane(row, row.panes[0].id, { view: 'search', keyword, onceSource: source });

/** もう 1 つ出す。隠れている画面があればそれを戻し、無ければ開いたばかりの画面を右端に足す。 */
export const addPane = (row: PaneRow, id: string, max: number): PaneRow => {
  if (row.count < row.panes.length) return { ...row, count: row.count + 1 };
  return row.panes.length >= max ? row : { panes: [...row.panes, newPane(id)], count: row.count + 1 };
};

/** 出ている画面を閉じる。最後の 1 つは閉じない。 */
export const removePane = (row: PaneRow, id: string): PaneRow => {
  const panes = row.panes.filter((pane) => pane.id !== id);
  return row.count <= 1 || panes.length === row.panes.length ? row : { panes, count: row.count - 1 };
};

/** 出すのを左から most 個までにする。隠れた画面の中身は残す。 */
export const hidePanes = (row: PaneRow, most: number): PaneRow =>
  most >= row.count ? row : { ...row, count: Math.max(1, most) };
