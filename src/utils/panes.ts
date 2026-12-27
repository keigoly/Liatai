// src/utils/panes.ts
// 画面（横に並べる、同じ画面の 1 つ分）の並びを扱う純粋関数

import type { PaneState, PostPeriod } from '../types/index';
import { parsePeriod } from './period.ts';

/** 開いたばかりの画面。拡張機能を開いた時と同じく、トレンドから始める。 */
export const newPane = (id: string): PaneState => ({ id, view: 'home', homeTab: 'trends', keyword: '' });

/** 横に並んだ画面の全部。 */
export interface PaneRow {
  /** 左から順。必ず 1 つ以上ある。 */
  panes: PaneState[];
  /** 左から何個を出しているか。残りは、幅が足りずに隠れている。 */
  count: number;
}

// ========== 保存と復元 ==========

type SavedPane = Pick<PaneState, 'keyword' | 'period'> & { isHidden?: true };

/**
 * 保存する形。検索を見ていない画面は、次に開いた時もトレンドから始まる。
 * 1 つだけで使っている間は、並べる機能が入る前と同じく、見ている検索も残さない。
 */
export const toSavedPanes = ({ panes, count }: PaneRow): SavedPane[] =>
  panes.map(({ view, keyword, period }, index) => ({
    ...(view === 'search' && (index > 0 || count > 1) ? { keyword, ...(period && { period }) } : { keyword: '' }),
    ...(index >= count && { isHidden: true }),
  }));

const restorePane = (saved: Record<string, unknown>, index: number, now: number): PaneState => {
  const pane = newPane(`pane-${index + 1}`);
  const keyword = typeof saved.keyword === 'string' ? saved.keyword.trim() : '';
  if (!keyword) return pane;
  const period = parsePeriod(saved.period, now);
  return { ...pane, view: 'search', keyword, ...(period && { period }) };
};

/** 保存してあった並びに戻す。何も無い時は 1 つから始める。手で書き換えられた値が入っていても壊れないようにする。 */
export const restorePanes = (value: unknown, max: number, now: number): PaneRow => {
  const items = (Array.isArray(value) ? value : []).filter((item) => typeof item === 'object' && item !== null).slice(0, max);
  const saved = items.length > 0 ? items : [{}];
  return { panes: saved.map((item, index) => restorePane(item, index, now)), count: Math.max(1, saved.filter(({ isHidden }) => isHidden !== true).length) };
};

// ========== 並びの操作 ==========

export type PanePatch = Partial<Omit<PaneState, 'id'>>;

export const updatePane = ({ panes, count }: PaneRow, id: string, patch: PanePatch): PaneRow =>
  ({ panes: panes.map((pane) => (pane.id === id ? { ...pane, ...patch } : pane)), count });

/** 左端の画面を検索から始める（新しいウィンドウで開いた時など）。期間があれば、過去のポストから。 */
export const openWithSearch = (row: PaneRow, keyword: string, period?: PostPeriod): PaneRow =>
  updatePane(row, row.panes[0].id, { view: 'search', keyword, period });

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

/**
 * 最前面のウィンドウから戻ってきた並び。最前面のウィンドウは広く開けないので、入りきらずに隠れた画面がある。それを、また出す。
 * @param hiddenBefore 最前面へ移す前から隠れていた数。
 */
export const bringBack = (row: PaneRow, hiddenBefore: number): PaneRow =>
  ({ ...row, count: Math.max(row.count, row.panes.length - hiddenBefore) });
