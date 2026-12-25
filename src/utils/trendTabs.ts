// src/utils/trendTabs.ts
// トレンドの画面のタブの並びを扱う純粋関数

import { DEFAULTS } from '../constants/index.ts';
import type { TrendTab, TrendTabItem } from '../types/index';

/** 保存してあった並びを、いまの版にあるタブに合わせる。知らない名前と重なりは除き、足りないタブは後ろにオンで足す。 */
export const arrangeTrendTabs = (saved: unknown): TrendTabItem[] => {
  const arranged: TrendTabItem[] = [];
  const add = (item?: Partial<TrendTabItem> | null) => {
    const known = DEFAULTS.TREND_TABS.find(({ tab }) => tab === item?.tab);
    if (known && !arranged.some(({ tab }) => tab === known.tab)) arranged.push({ tab: known.tab, isOn: item?.isOn !== false });
  };
  if (Array.isArray(saved)) saved.forEach(add);
  DEFAULTS.TREND_TABS.forEach(add);
  return arranged;
};

/** tab を、上から to 番目（0 から）へ移した並び。動かせない場所なら、元のまま返す。 */
export const moveTrendTab = (items: TrendTabItem[], tab: TrendTab, to: number): TrendTabItem[] => {
  const moved = items.find((item) => item.tab === tab);
  if (!moved || !items[to] || items[to] === moved) return items;
  const others = items.filter((item) => item !== moved);
  return [...others.slice(0, to), moved, ...others.slice(to)];
};

/** 画面に出すタブ（左から順）。全部オフの時は、ランキングだけを出す。 */
export const shownTrendTabs = (items: TrendTabItem[]): TrendTab[] => {
  const tabs = items.filter(({ isOn }) => isOn).map(({ tab }) => tab);
  return tabs.length > 0 ? tabs : ['ranking'];
};

/** 見ているタブ。まだ選んでいない時と、選んだタブがオフにされた時は、一番左。 */
export const currentTrendTab = (tabs: TrendTab[], picked?: TrendTab): TrendTab =>
  picked && tabs.includes(picked) ? picked : tabs[0];
