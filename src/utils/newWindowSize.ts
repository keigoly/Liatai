// src/utils/newWindowSize.ts
// 「新しいウィンドウで開く」のウィンドウの大きさを決める計算

import { NEW_WINDOW, PANES } from '../constants/index.ts';

export interface Size {
  width: number;
  height: number;
}

/** ふつうのウィンドウで開く時の大きさ。横に並んでいる時は、並びごと入る幅にする。 */
export const newWindowSize = (paneCount: number, currentWidth: number, screenHeight: number): Size => ({
  width: paneCount > 1 ? Math.max(paneCount * PANES.WIDTH_PX, currentWidth) : NEW_WINDOW.WIDTH_PX,
  height: Math.min(screenHeight - 40, NEW_WINDOW.MAX_HEIGHT_PX),
});

/**
 * 最前面のウィンドウの、中身の大きさ。出したい大きさ（wanted）を、Chrome が開かせてくれる面積に収める。
 * 並べた画面が隠れないように、まず高さを譲って幅を取り、低くなりすぎる時だけ幅も譲る。
 */
export const onTopSize = (wanted: Size, paneCount: number, screen: Size): Size => {
  const area = screen.width * screen.height * NEW_WINDOW.ON_TOP_AREA_RATIO;
  const width = Math.min(
    wanted.width,
    Math.max(area / NEW_WINDOW.ON_TOP_HEIGHT_PX, paneCount * PANES.MIN_ADD_PX),
    area / NEW_WINDOW.ON_TOP_MIN_HEIGHT_PX,
  );
  return { width: Math.floor(width), height: Math.floor(Math.min(wanted.height, area / width - NEW_WINDOW.ON_TOP_FRAME_PX)) };
};
