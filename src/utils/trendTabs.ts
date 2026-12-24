// src/utils/trendTabs.ts
// トレンドの画面のタブの並びを扱う純粋関数

import type { TrendTab, TrendTabItem } from '../types/index';

/** 画面に出すタブ（左から順）。全部オフの時は、ランキングだけを出す。 */
export const shownTrendTabs = (items: TrendTabItem[]): TrendTab[] => {
  const tabs = items.filter(({ isOn }) => isOn).map(({ tab }) => tab);
  return tabs.length > 0 ? tabs : ['ranking'];
};

/** 見ているタブ。まだ選んでいない時と、選んだタブがオフにされた時は、一番左。 */
export const currentTrendTab = (tabs: TrendTab[], picked?: TrendTab): TrendTab =>
  picked && tabs.includes(picked) ? picked : tabs[0];
