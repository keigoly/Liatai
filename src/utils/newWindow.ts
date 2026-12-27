// src/utils/newWindow.ts
// 「新しいウィンドウで開く」のウィンドウと、それを最前面に出し続けるしくみ
//
// chrome.windows には、最前面の指定が無い。できるのは、ページから開くピクチャー イン ピクチャーのウィンドウ（Chrome 116 以降）だけで、
// それも、サイドパネルのページからは開けない。そこで、新しいウィンドウを「土台」にして開き、土台のページから最前面のウィンドウを開く。
// 出している間、土台はしまっておく（土台が閉じると、最前面のウィンドウも閉じる）。
//
// 最前面のウィンドウの中には、同じ拡張機能の画面を枠で入れて、開き直す。土台の画面をそのまま移すと、
// しまってある土台のタイマーを Chrome が間引くので、自動更新が遅れる。

import { DEFAULTS, NEW_WINDOW, STORAGE_KEYS } from '../constants/index';
import type { PostPeriod } from '../types/index';
import { onlyChanged, onTopSize, shapeToShow, type Position, type Size } from './newWindowSize';
import { bringBack, type PaneRow } from './panes';
import { parsePeriod } from './period';
import { loadStorage, saveStorage } from './storage';

const readParams = () => new URLSearchParams(window.location.search);

/** 「新しいウィンドウで開く」で開いた画面（最前面のウィンドウの中も含む）。 */
export const isNewWindow = readParams().get('popup') === 'true';

/** 最前面のウィンドウの中の画面。 */
export const isOnTopWindow = window.parent !== window && readParams().get('onTop') === 'true';

/** 最前面に出せる環境か。 */
export const canStayOnTop = 'documentPictureInPicture' in window && typeof chrome !== 'undefined' && !!chrome.windows;

// ========== 画面を出している場所 ==========

/**
 * このページの画面を、いまどこに出しているか。
 * opening は、最前面のウィンドウを開いている途中で、まだどこにも出していない。moving は、ここに出したまま、移している途中。
 */
type Place = 'opening' | 'here' | 'moving' | 'onTop';

let place: Place = readParams().has('onTopId') ? 'opening' : 'here';
const watchers = new Set<() => void>();

export const getPlace = (): Place => place;
export const watchPlace = (onChange: () => void): (() => void) => {
  watchers.add(onChange);
  return () => void watchers.delete(onChange);
};
const setPlace = (next: Place): void => {
  place = next;
  watchers.forEach((notify) => notify());
};

// ========== 見ている検索の受け渡し ==========

/** 検索ワードと、過去のポストを見ているならその期間を、URL の値に入れる。何も検索していなければ消す。 */
export const setSearchParams = (params: URLSearchParams, keyword: string, period?: PostPeriod): void => {
  for (const [name, value] of Object.entries({ q: keyword, since: period?.since, until: period?.until })) {
    if (keyword && value !== undefined) params.set(name, String(value));
    else params.delete(name);
  }
};

/** 開いた時の URL に付いていた検索（新しいウィンドウで開いた時）。 */
export const readSearchParams = (): { keyword: string; period?: PostPeriod } => {
  const { q = '', since, until } = Object.fromEntries(readParams());
  return { keyword: q, period: parsePeriod({ since, until }, Date.now()) };
};

/** 見ている検索を URL に残す。場所を移す時は画面を開き直すので、そこから続きを出す。 */
export const keepSearchInUrl = (keyword: string, period?: PostPeriod): void => {
  const params = readParams();
  setSearchParams(params, keyword, period);
  window.history.replaceState(null, '', `?${params}`);
};

// ========== 横の並びの受け渡し ==========

// 保存してある並びは、開いている画面の全部で 1 つしか無い。同時に開いているサイドパネルが、狭くて隠した形で書き換えていることが
// あるので、移す時はそれに頼らず、最前面のウィンドウに入れた枠の印（data-…）で渡す。
const ownFrame = isOnTopWindow ? (window.frameElement as HTMLIFrameElement) : null;

let currentRow: PaneRow | undefined;
let handedRow: PaneRow | undefined = ownFrame?.dataset.handed && JSON.parse(ownFrame.dataset.handed);
delete ownFrame?.dataset.handed; // 読み込み直した時（設定を読み込んだ後など）は、保存してある並びから始める

/** 移ってくる前の画面の並び。移ってきたのでなければ無い。 */
export const getHandedRow = (): PaneRow | undefined => handedRow;

/** いまの並びを控える。並びが変わるたびに呼ぶ。 */
export const keepRow = (row: PaneRow): void => {
  currentRow = row;
  if (ownFrame) ownFrame.dataset.row = JSON.stringify(row);
};

/** このページのウィンドウを変える。ディスプレイの外へ半分以上はみ出す位置は、Chrome が断る。 */
const updateThisWindow = async (update: chrome.windows.UpdateInfo): Promise<void> => {
  const { id } = await chrome.windows.getCurrent();
  if (id !== undefined) await chrome.windows.update(id, update);
};

// ========== 最前面へ移す・戻す ==========

const boundsOf = ({ screenX: left, screenY: top, outerWidth: width, outerHeight: height }: Window): Size & Position => ({ left, top, width, height });

/** このウィンドウの、最前面へ移す前の様子。 */
interface Before {
  /** 大きさと場所をそのまま移せない時（最大化している時や、Chrome が小さく抑える時）の、元の状態。 */
  state?: chrome.windows.Window['state'];
  /** 幅が足りずに、隠れていた画面の数。 */
  hiddenCount: number;
}

/** このページが開いた、最前面のウィンドウ。 */
interface OnTopWindow {
  window: Window;
  frame: HTMLIFrameElement;
  id?: number;
  /** サイドパネルから直に開いた時は無い（このウィンドウは、まだ一度も出していない）。 */
  before?: Before;
  /** このウィンドウから移して、出した時の大きさと場所。 */
  placed?: Size & Position;
}
let onTop: OnTopWindow | null = null;

/** 前に最前面へ移した時の、頼んだ大きさと元の場所と、最前面のウィンドウを最後に置いていた場所。 */
let lastMove = { from: '', place: { left: 0, top: 0 } };

/** しまってあるページのタイマーは遅れるので、出ている方のページ（page）で待つ。 */
const wait = (page: Window, ms: number) => new Promise((resolve) => page.setTimeout(resolve, ms));

/** ウィンドウは、動きながら出てくる。入れ替える時は、片方が出きるまで、もう片方を残しておく。 */
const waitForSwap = (page: Window) => wait(page, NEW_WINDOW.SWAP_MS);

/** このウィンドウをしまう。もうしまってある時に頼むと、逆に出てきてしまうので、確かめてから頼む。 */
const putAway = async (): Promise<void> => {
  const { state } = await chrome.windows.getCurrent();
  if (state !== 'minimized') await updateThisWindow({ state: 'minimized' });
};

/** 画面を、最前面のウィンドウへ移す。ボタンなどを押した直後でないと、Chrome が開かせない。 */
const moveToTop = async (size: Size, bounds?: Position & Partial<Size>, before?: Before): Promise<void> => {
  const opened = await window.documentPictureInPicture!.requestWindow({ ...size, disallowReturnToOpener: true });
  saveStorage(STORAGE_KEYS.ALWAYS_ON_TOP, true);

  const page = opened.document;
  page.title = document.title;
  page.documentElement.style.colorScheme = 'dark'; // 画面が出るまでの間、白く光らないようにする

  const params = readParams();
  params.delete('onTopId');
  params.set('onTop', 'true');
  const frame = page.createElement('iframe');
  frame.src = `${window.location.pathname}?${params}`;
  frame.style.cssText = 'position: fixed; inset: 0; width: 100%; height: 100%; border: 0; visibility: hidden';
  if (currentRow) frame.dataset.handed = JSON.stringify(currentRow);
  const drawn = new Promise((resolve) => frame.addEventListener('drawn', resolve, { once: true }));

  const current: OnTopWindow = { window: opened, frame, before };
  onTop = current;
  frame.addEventListener('moveback', () => void moveBackByUser());
  opened.addEventListener('pagehide', () => void handleClosed(current));
  page.body.append(frame);

  // 先に出ていた最前面のウィンドウは、閉じる途中でまだ一覧に残っていることがある。一覧は開いた順なので、最後のものが自分
  const own = (await chrome.windows.getAll()).filter(({ alwaysOnTop }) => alwaysOnTop).at(-1);
  current.id = own?.id;
  // はみ出していて動かせない時は、Chrome が出した場所のままにする
  if (bounds && own?.id !== undefined) await chrome.windows.update(own.id, onlyChanged(bounds, own)).catch(() => undefined);

  // 読み込んだだけの時は、まだ下地の明るい色しか無い
  await drawn;
  frame.style.visibility = 'visible';
  if (before) {
    current.placed = boundsOf(opened);
    await waitForSwap(opened); // 透けている間にしまうと、しまう動きが見えてしまう
  }
  if (onTop !== current) return; // 待っている間に、もう切り替えられた
  setPlace('onTop');
  await putAway();
  if (before?.state !== 'fullscreen') return;
  // macOS では、全画面から直にはしまえず、全画面が解けるだけになる。解け終わってから、もう一度頼む
  await wait(opened, NEW_WINDOW.LEAVE_FULLSCREEN_MS);
  if (onTop === current) await putAway();
};

/**
 * 画面を、このウィンドウに出す。
 * @param bounds 最前面のウィンドウから移す、大きさと場所。
 * @param stateBefore 最前面へ移す前の、このウィンドウの状態（shapeToShow の before）。
 */
const showHere = async (search: URLSearchParams, bounds: Partial<Size & Position>, stateBefore?: Before['state']): Promise<void> => {
  search.delete('onTopId');
  search.delete('onTop');
  window.history.replaceState(null, '', `?${search}`);
  const { state } = await chrome.windows.getCurrent();
  const { state: nextState, ...nextBounds } = shapeToShow(state, stateBefore, bounds);
  const wasPutAway = state === 'minimized';
  if (wasPutAway) {
    // しまったまま、画面を描いて、大きさと場所も合わせておく。出しながら変えると、元の大きさから縮んでいく途中が見えてしまう。
    // Windows では、しまってある間に変えた大きさが効かないので、出す時にもう一度渡す
    setPlace('here');
    await updateThisWindow(nextBounds).catch(() => undefined);
  }
  await updateThisWindow({ ...nextBounds, ...(nextState && { state: nextState }), focused: true })
    .catch(() => updateThisWindow({ state: 'normal', focused: true }));
  if (wasPutAway) return;
  // もう出ていた時は、形が変わってから描く。狭いうちに描くと、入りきらない画面を隠してしまう
  await waitForSwap(window);
  setPlace('here');
};

/**
 * 最前面のウィンドウに出しているものを控える。閉じた後は読めないので、閉じる前か、閉じた直後に呼ぶ。
 * @returns 控えた続きを、このウィンドウに出す関数。
 */
const takeOver = ({ window: opened, frame, before, placed }: OnTopWindow): (() => Promise<void>) => {
  const search = new URLSearchParams(frame.contentWindow?.location.search);
  const row: PaneRow | undefined = frame.dataset.row && JSON.parse(frame.dataset.row);
  const bounds = boundsOf(opened);
  return () => {
    handedRow = row && before ? bringBack(row, before.hiddenCount) : row;
    lastMove.place = { left: bounds.left, top: bounds.top };
    return showHere(search, onlyChanged(bounds, placed), before?.state);
  };
};

/** 最前面のウィンドウの画面を、このウィンドウへ戻す。 */
const moveBack = async (): Promise<void> => {
  if (!onTop) return;
  const current = onTop;
  onTop = null;
  await takeOver(current)();
  await waitForSwap(current.window); // 出きる前に閉じると、どちらも見えない間ができる
  current.window.close();
};

/** 「最前面」を切った時。次に開く時も、最前面にしない。 */
export const moveBackByUser = async (): Promise<void> => {
  saveStorage(STORAGE_KEYS.ALWAYS_ON_TOP, false);
  await moveBack();
};

/**
 * 最前面のウィンドウが閉じた時。「×」で閉じたなら、このウィンドウも閉じる。
 * 最前面に出せるのは Chrome 全体で 1 つだけなので、別の画面や動画の小窓が最前面に出ると、先に出ていた方は閉じる。その時は、ふつうのウィンドウに戻す。
 */
const handleClosed = async (closed: OnTopWindow): Promise<void> => {
  if (onTop !== closed) return;
  onTop = null;
  const showRest = takeOver(closed);
  // 動画の小窓は、ウィンドウの一覧に出ない。「×」を押すとそのウィンドウが手前になってから閉じるので、手前に無いまま閉じたなら、替わられている
  const wasInFront = closed.window.document.hasFocus();
  const others = (await chrome.windows.getAll()).filter(({ id, alwaysOnTop }) => alwaysOnTop && id !== closed.id);
  if (wasInFront && others.length === 0) window.close();
  else await showRest();
};

/** 最前面のウィンドウの中から、土台のページへ知らせる。 */
const tellBase = (name: 'drawn' | 'moveback') => void window.frameElement?.dispatchEvent(new Event(name));

/** 画面を描き終えた時に呼ぶ。最前面のウィンドウの中なら、ここで初めて見えるようになる。 */
export const notifyDrawn = (): void => {
  if (isOnTopWindow) tellBase('drawn');
};

/** 「最前面」の切り替えを出すか。「新しいウィンドウで開く」のウィンドウにだけ出す。 */
export const hasOnTopSwitch = isOnTopWindow || (isNewWindow && canStayOnTop);

/** 「最前面」を切り替える。どちらへ切り替えても、画面は開き直しになる。 */
export const toggleOnTop = async (paneCount: number): Promise<void> => {
  setPlace('moving');
  if (isOnTopWindow) {
    tellBase('moveback');
    return;
  }
  try {
    const { state } = await chrome.windows.getCurrent();
    const outside = { width: window.outerWidth, height: window.outerHeight };
    const wanted = { width: outside.width, height: outside.height - NEW_WINDOW.ON_TOP_FRAME_PX };
    const size = onTopSize(wanted, paneCount, window.screen);
    const isWhole = state === 'normal' && size.width === wanted.width && size.height === wanted.height;
    const here = { left: window.screenX, top: window.screenY };
    // 前と同じ形から移すなら、最前面のウィンドウを、前に置いていた場所に出す（大きさは Chrome が覚えていて、前のまま開く）
    const from = JSON.stringify([size, here]);
    lastMove = { from, place: from === lastMove.from ? lastMove.place : here };
    const hiddenCount = currentRow ? currentRow.panes.length - currentRow.count : 0;
    // 枠の太さは OS で違い、頼んだだけだと少しずれるので、そのまま移せる時は、外側の大きさも渡す
    await moveToTop(size, { ...lastMove.place, ...(isWhole && outside) }, { state: isWhole ? undefined : state, hiddenCount });
  } catch (error) {
    console.error('最前面に切り替えられませんでした', error);
    setPlace('here');
  }
};

// ========== 開く ==========

/** 土台とサイドパネルのやり取り。土台が onTopId だけを送ると、サイドパネルが大きさを返す。出し終わったら isDone を付けて送る。 */
interface OnTopMessage {
  onTopId: string;
  isDone?: boolean;
}

const openOnTop = (search: URLSearchParams, size: Size): Promise<void> =>
  new Promise((resolve, reject) => {
    const onTopId = crypto.randomUUID();
    setTimeout(reject, 10000, new Error('土台のウィンドウから返事がありません'));
    chrome.runtime.onMessage.addListener((message: OnTopMessage, _sender, reply: (size: Size) => void) => {
      if (message.onTopId !== onTopId) return;
      // ボタンを押したのは、このサイドパネルの中。最前面のウィンドウを開く許しは、この返事と一緒に土台へ渡る
      if (message.isDone) resolve();
      else reply(size);
    });
    const url = chrome.runtime.getURL(`index.html?${search}&onTopId=${onTopId}`);
    chrome.windows.create({ url, type: 'popup', state: 'minimized' }).catch(reject);
  });

/** サイドパネルから、新しいウィンドウで開く。サイドパネルは閉じる。 */
export const openNewWindow = async (search: URLSearchParams, size: Size, paneCount: number): Promise<void> => {
  if (typeof chrome === 'undefined' || !chrome.windows) {
    window.open(`${window.location.pathname}?${search}`, '_blank', `width=${size.width},height=${size.height},popup=true`);
    return;
  }
  if (canStayOnTop && loadStorage(STORAGE_KEYS.ALWAYS_ON_TOP, DEFAULTS.ALWAYS_ON_TOP)) {
    await openOnTop(search, onTopSize(size, paneCount, window.screen));
  } else {
    void chrome.windows.create({ url: chrome.runtime.getURL(`index.html?${search}`), type: 'popup', ...size });
  }
  window.close();
};

/** 最前面で開くために開いた土台なら、最前面のウィンドウを開く。開けない時は、ふつうのウィンドウとして出す。 */
export const openOnTopIfAsked = async (): Promise<void> => {
  const onTopId = readParams().get('onTopId');
  if (!onTopId) return;
  let size: Size | undefined;
  try {
    size = await chrome.runtime.sendMessage<OnTopMessage, Size | undefined>({ onTopId });
    // 読み込み直した時などは、頼んだサイドパネルがもう無い
    if (!size) throw new Error('返事がありません');
    await moveToTop(size);
  } catch (error) {
    console.error('最前面で開けないので、ふつうのウィンドウで開きます', error);
    await showHere(readParams(), size ?? {});
  }
  await chrome.runtime.sendMessage<OnTopMessage>({ onTopId, isDone: true }).catch(() => {});
};
