// src/hooks/usePaneLayout.ts
// 並べた画面の幅と、その右に空いた場所（案内と「＋」）を、枠（サイドパネル・ウィンドウ）の幅に合わせて動かすフック。
//
//   引っ張っている間 … 並んでいる画面は伸ばさず、広がった分を右に空ける。もう 1 つ入る幅になると、案内が「＋」に変わる
//   止まった時       … 途中で切れた画面や、細い空きが残らないように揃える。文字の大きさ（倍率）を変えるのも、この時だけ
//
// 幅は動いている間ずっと変わるので、React の描き直しを通さず、それぞれの要素へ直接書く。

import { useEffectEvent, useLayoutEffect, useRef, type RefObject } from 'react';
import { PANES } from '../constants/index';
import { findFrameLimit, watchWindowSize } from '../utils/frameLimit';
import { frameToAdd, mostThatFit, pullPanes, restPanes, zoomFor, type PaneFit } from '../utils/paneLayout';

interface PaneLayoutProps {
  /** 出している画面の数。 */
  count: number;
  /** 止まるたびに、この枠に入っている数を知らせる。count より少なければ、右端の画面が入りきっていない。 */
  onSettle: (fitCount: number) => void;
  /** 他の画面に埋め込まれている時。画面は 1 つだけで、幅の調整もしない。 */
  isEmbedded: boolean;
}

interface PaneLayout {
  /** 画面を並べる場所に付ける。 */
  boardRef: RefObject<HTMLElement | null>;
  /** 並べた画面の右に空いた場所に付ける。 */
  gapRef: RefObject<HTMLDivElement | null>;
}

const easeOut = (t: number): number => 1 - (1 - t) ** 3;

/** 画面を並べた残りの幅。 */
const freeWidth = ({ count, width }: PaneFit): number => window.innerWidth - count * width;

const runLayout = (board: HTMLElement, gap: HTMLElement, firstCount: number, onSettle: (fitCount: number) => void) => {
  // 最後に止まった時の形。引っ張っている間の幅は、ここから決める（行って戻れば、元の幅に戻る）。
  // 幅の Infinity は、開いた時や数が変わった時の「広げられるだけ広げる」
  let resting: PaneFit = { count: firstCount, width: Infinity };
  let shownWidth = 0;
  let zoom = 1;
  // 枠を広げられる限りの幅。調べ終わるまでは、ディスプレイの幅まで広げられることにしておく
  let limit = window.screen.availWidth;
  // 開くところも、引っ張っている間と同じに扱う（止まるまでは、入りきらない画面を隠さない）
  let isMoving = true;
  let isStopped = false;
  let timer = 0;
  let animation = 0;

  // 限りが分かるまで（10〜20 ミリ秒ほど）は見せない。分かった途端に並びが変わって、開いた瞬間にちらつくことがある
  const setShown = (isShown: boolean) => {
    for (const element of [board, gap]) element.style.opacity = isShown ? '' : '0';
  };

  const frameNeeded = (count: number) => frameToAdd(count, Math.max(limit, window.innerWidth));

  /** いまの枠で止まった時の形。入りきらない画面は、数に入れない。 */
  const restingFit = (): PaneFit => {
    const most = mostThatFit(window.innerWidth);
    const next = resting.count > most ? { count: most, width: Infinity } : resting;
    return { count: next.count, width: restPanes(window.innerWidth, next, frameNeeded(next.count)) };
  };

  /** @param gapWidth 右に空いた場所の幅。揃える動きの途中では、揃え終わった時の幅を渡す（消える場所に案内を出さない）。 */
  const show = ({ count, width }: PaneFit, nextZoom: number, gapWidth: number) => {
    shownWidth = width;
    zoom = nextZoom;
    board.style.zoom = `${zoom}`;
    board.style.gridAutoColumns = `${width / zoom}px`;

    const needed = frameNeeded(count);
    const isHidden = needed === null || gapWidth < 1;
    gap.hidden = isHidden;
    if (isHidden) return;
    const lacking = Math.max(0, needed - window.innerWidth);
    gap.style.left = `${count * width}px`;
    gap.style.setProperty('--pulled', `${gapWidth / (gapWidth + lacking)}`);
    gap.toggleAttribute('data-ready', lacking === 0);
  };

  /** 止まった時の形へ揃える。 */
  const settle = () => {
    isMoving = false;
    window.clearTimeout(timer);
    cancelAnimationFrame(animation);
    // 幅 0 は、閉じるところ。1 つに減ったことにして保存すると、次に開いた時に並びが戻らない。
    // しまってある間の幅も、出した時の幅とは違うことがある。出てきてから揃える（onShown）
    if (window.innerWidth === 0 || document.hidden) return;

    resting = restingFit();
    const { count, width } = resting;
    const gapWidth = freeWidth(resting);
    // 倍率を毎コマ変えると重いので、1 回だけ変える。文字が切れないように、縮める時は最初に、戻す時は最後に
    const finalZoom = zoomFor(resting);
    const movingZoom = Math.min(zoom, finalZoom);
    const from = shownWidth;
    const startedAt = performance.now();
    const isInstant = Math.abs(width - from) < 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const step = () => {
      const t = isInstant ? 1 : Math.min(1, (performance.now() - startedAt) / PANES.SETTLE_MS);
      show({ count, width: from + (width - from) * easeOut(t) }, t < 1 ? movingZoom : finalZoom, gapWidth);
      if (t < 1) animation = requestAnimationFrame(step);
    };
    step();
    onSettle(count);
    setShown(true);
    void readLimit();
  };

  const onResize = () => {
    // サイドパネルは幅 0 で始まり、少し後に本当の幅になる。閉じる時も 0 になる
    if (window.innerWidth === 0) return;
    cancelAnimationFrame(animation);
    if (!isMoving) {
      isMoving = true;
      void readLimit();
    }
    if (resting.width === Infinity) {
      const fit = restingFit();
      show(fit, zoomFor(fit), freeWidth(fit));
    } else {
      const fit = { count: resting.count, width: pullPanes(window.innerWidth, resting, frameNeeded(resting.count)) };
      show(fit, zoom, freeWidth(fit));
    }
    window.clearTimeout(timer);
    timer = window.setTimeout(settle, PANES.SETTLE_DELAY_MS);
  };

  /** 枠の限りは、ウィンドウの大きさやタブの並べ方で変わる。枠の動き始めと止まった時、ウィンドウの大きさが変わった時に確かめ直す。 */
  const readLimit = async () => {
    const next = await findFrameLimit().catch(() => window.screen.availWidth);
    if (isStopped) return;
    if (next !== limit) {
      limit = next;
      if (isMoving) onResize();
      else settle();
    }
    setShown(true);
  };

  const onShown = () => {
    if (!document.hidden) onResize();
  };

  setShown(false);
  onResize();
  void readLimit();
  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onShown);
  const unwatch = watchWindowSize(() => void readLimit());
  return {
    setCount: (count: number) => {
      if (count === resting.count) return;
      resting = { count, width: Infinity };
      settle();
    },
    stop: () => {
      isStopped = true;
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onShown);
      unwatch();
      window.clearTimeout(timer);
      cancelAnimationFrame(animation);
    },
  };
};

export function usePaneLayout({ count, onSettle, isEmbedded }: PaneLayoutProps): PaneLayout {
  const boardRef = useRef<HTMLElement>(null);
  const gapRef = useRef<HTMLDivElement>(null);
  const layoutRef = useRef<ReturnType<typeof runLayout>>(null);

  const start = useEffectEvent((board: HTMLElement, gap: HTMLElement) => runLayout(board, gap, count, onSettle));
  useLayoutEffect(() => {
    if (isEmbedded || !boardRef.current || !gapRef.current) return;
    const layout = start(boardRef.current, gapRef.current);
    layoutRef.current = layout;
    return layout.stop;
  }, [isEmbedded]);

  useLayoutEffect(() => layoutRef.current?.setCount(count), [count]);

  return { boardRef, gapRef };
}
