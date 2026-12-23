// src/utils/paneLayout.ts
// 画面を横に並べる時の幅と、「＋」を出す時の決め方（純粋関数）

export interface PaneFit {
  /** 並んでいる画面の数。 */
  count: number;
  /** 1 画面の幅（px）。どの画面も同じ。 */
  width: number;
}

type LimitName = 'MAX' | 'WIDTH_PX' | 'MAX_WIDTH_PX' | 'MIN_ADD_PX' | 'MIN_KEEP_PX' | 'MIN_LAYOUT_PX' | 'ADD_PX' | 'MIN_GAP_PX' | 'EDGE_PX';
type PaneLimits = Record<LimitName, number>;

/**
 * もう 1 つ足せるようになる枠の幅。元の大きさの画面が、もう 1 つ入る幅にする。
 * 枠がそこまで広がらない時は、広げ切る少し手前にする。
 * @param maxFrame 枠を広げられる限りの幅。
 * @returns 広げ切っても、読める大きさでは入らない時は null。
 */
export const frameToAdd = (count: number, maxFrame: number, limits: PaneLimits): number | null => {
  const next = count + 1;
  const frame = Math.min(next * limits.WIDTH_PX, maxFrame - limits.EDGE_PX);
  const isEnough = frame >= next * limits.MIN_ADD_PX && frame >= count * limits.WIDTH_PX + limits.ADD_PX;
  return next <= limits.MAX && isEnough ? frame : null;
};

/**
 * 引っ張っている途中の 1 画面の幅。並んでいる画面は伸ばさず、広がった分は右に空ける。
 * 縮めて並べてある時だけは、先に元の幅まで戻す。もう足せない時は、画面を広げて埋める。
 */
export const pullPanes = (frame: number, { count, width }: PaneFit, toAdd: number | null, limits: PaneLimits): number => {
  const even = frame / count;
  return Math.min(frame, Math.max(width, toAdd === null ? even : Math.min(even, limits.WIDTH_PX)));
};

/**
 * 止まっている時の 1 画面の幅。途中で切れた画面も、意味の分からない細い空きも残さない。
 * @param fit width に Infinity を渡すと、いまの幅にとらわれず、広げられるだけ広げる（開いた時や、数が変わった時）。
 */
export const restPanes = (frame: number, { count, width }: PaneFit, toAdd: number | null, limits: PaneLimits): number => {
  const even = frame / count;
  if (toAdd === null) return even;
  // 「＋」が出る幅まで引っ張った時に、それを置く場所が必ず残る幅
  const widest = Math.min(limits.MAX_WIDTH_PX, (toAdd - limits.ADD_PX) / count);
  const rest = Math.min(even, widest, Math.max(width, limits.WIDTH_PX));
  return frame - rest * count < limits.MIN_GAP_PX ? even : rest;
};

/** この幅の枠に、並べておける数。 */
export const mostThatFit = (frame: number, limits: PaneLimits): number => Math.max(1, Math.floor(frame / limits.MIN_KEEP_PX));

/** 狭い所に並べる時に、折り返しを増やさず収まるように、中身全体を縮める倍率。 */
export const zoomFor = ({ count, width }: PaneFit, limits: PaneLimits): number =>
  count > 1 ? Math.min(1, width / limits.MIN_LAYOUT_PX) : 1;

/**
 * サイドパネルの中身を、どこまで広げられるか。
 * Chrome は、パネルをウィンドウの 3 分の 2 までに抑え、ページの側にも 200px を残す。18px は、パネルの左右の縁。
 * 決まりは Chrome のソースで確かめ、148 と 159 の実測とも合わせた（2026-12-23）。
 * @param frame いまの中身の幅。
 * @param pageWidth いまのページの側の幅。
 * @param pageZoom ページの拡大率。中身の幅だけは、拡大した分だけ小さい数になる。
 */
export const widestSidePanel = (windowWidth: number, frame: number, pageWidth: number, pageZoom: number): number =>
  Math.min(Math.floor((windowWidth * 2) / 3) - 18, frame * pageZoom + pageWidth - 200) / pageZoom;
