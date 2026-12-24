// src/utils/frameLimit.ts
// 枠（サイドパネル・ウィンドウ）を、どこまで広げられるか。それが変わるのはいつか

import { NEW_WINDOW } from '../constants/index';
import { isOnTopWindow } from './newWindow';
import { widestSidePanel } from './paneLayout';

/** 広げ切った時の、中身の幅（px）。これより先まで引っ張るようには案内しない。 */
export const findFrameLimit = async (): Promise<number> => {
  const screenWidth = isOnTopWindow ? window.screen.width * NEW_WINDOW.ON_TOP_SIDE_RATIO : window.screen.availWidth;
  // 拡張機能として開いていない時（開発用のサーバーなど）
  if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.windows) return screenWidth;

  // 新しいウィンドウかタブで開いている時は、自分のタブが返る。サイドパネルでは返らない
  const ownTab = await chrome.tabs.getCurrent();
  if (ownTab?.id !== undefined) return screenWidth / (await chrome.tabs.getZoom(ownTab.id));
  if (isOnTopWindow) return screenWidth;

  const [{ width: windowWidth = screenWidth }, [page]] = await Promise.all([
    chrome.windows.getCurrent(),
    chrome.tabs.query({ active: true, currentWindow: true }),
  ]);
  if (page?.id === undefined) return screenWidth;
  const { defaultZoomFactor = 1 } = await chrome.tabs.getZoomSettings(page.id);
  // 1 つのウィンドウに 2 つのページを並べて見ている時は、片方の幅しか分からない
  const isSplit = 'splitViewId' in page && page.splitViewId !== -1;
  return widestSidePanel(windowWidth, window.innerWidth, (!isSplit && page.width) || windowWidth, defaultZoomFactor);
};

/**
 * ウィンドウの大きさが変わった時に知らせる。サイドパネルの幅が変わらなければ、中のページに resize は届かない。
 * @returns 知らせるのをやめる関数。
 */
export const watchWindowSize = (onChange: () => void): (() => void) => {
  const event = typeof chrome === 'undefined' ? undefined : chrome.windows?.onBoundsChanged;
  event?.addListener(onChange);
  return () => event?.removeListener(onChange);
};
