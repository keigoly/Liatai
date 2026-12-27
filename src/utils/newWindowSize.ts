// src/utils/newWindowSize.ts
// 「新しいウィンドウで開く」のウィンドウの大きさを決める計算

import { NEW_WINDOW, PANES } from '../constants/index.ts';

export interface Size {
  width: number;
  height: number;
}

export interface Position {
  left: number;
  top: number;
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

/**
 * ウィンドウの大きさと場所（bounds）のうち、いま（current）と違う所だけ。
 * ディスプレイの倍率が 125% などの時、Chrome は、同じ大きさを渡し直すだけでも 1〜2px 大きくする。
 */
export const onlyChanged = (bounds: Partial<Size & Position>, current: Partial<Size & Position> = {}): Partial<Size & Position> =>
  Object.fromEntries(Object.entries(bounds).filter(([name, value]) => value !== current[name as keyof (Size & Position)]));

type WindowState = NonNullable<chrome.windows.Window['state']>;

/**
 * 最前面から戻す時に、元のウィンドウをどの形で出すか。空なら、いまの形のまま。
 * @param state 元のウィンドウの、いまの状態。
 * @param before 最前面へ移す前の状態。大きさも場所も、そのまま最前面のウィンドウへ移せていた時は無い。
 * @param onTop 最前面のウィンドウの大きさと場所のうち、出した後に、利用者が変えた所。
 */
export const shapeToShow = (state: WindowState | undefined, before: WindowState | undefined, onTop: Partial<Size & Position>): chrome.windows.UpdateInfo => {
  // 移せていたなら、最前面のウィンドウのあった所に出す。利用者が、もう広げてあれば触らない
  if (!before) return state === 'maximized' || state === 'fullscreen' ? {} : { state: 'normal', ...onTop };
  // 移せていなかったなら、元の形へ戻す。もう出してある時も触らない。ただし、全画面は、しまう時に解けている
  return state === 'minimized' || before === 'fullscreen' ? { state: before } : {};
};
