// src/components/home/TrendTabs.tsx
// トレンドの画面のタブ（ランキング・人気ポストなど）。入り切らない分は、横へ動かして見る

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { TranslationKey } from '../../i18n/translations';
import type { TrendTab } from '../../types/index';

interface TrendTabsProps {
  t: (key: TranslationKey) => string;
  /** 左から順。 */
  tabs: TrendTab[];
  current: TrendTab;
  onChange: (tab: TrendTab) => void;
}

/** 続きがある側に出す矢印。キーボードと読み上げでは、タブを順に移るだけで動くので、マウスのためだけに置く。 */
const More = ({ side, onClick }: { side: 'left' | 'right'; onClick: () => void }) => (
  <button
    type="button"
    tabIndex={-1}
    aria-hidden="true"
    onClick={onClick}
    className={`absolute inset-y-0 flex items-center from-[var(--bg-color)] from-50% to-transparent text-gray-400 hover:text-white transition-colors ${
      side === 'left' ? 'left-0 pl-1 pr-5 bg-gradient-to-r' : 'right-0 pl-5 pr-1 bg-gradient-to-l'
    }`}
  >
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d={side === 'left' ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6'} />
    </svg>
  </button>
);

export const TrendTabs = ({ t, tabs, current, onChange }: TrendTabsProps) => {
  const rowRef = useRef<HTMLDivElement>(null);
  const isPlaced = useRef(false);
  const [more, setMore] = useState({ left: false, right: false });
  const order = tabs.join();

  // 両端のタブが見えているかで、続きがあるかを決める（枠の幅が変わった時にも、知らせが来る）
  useEffect(() => {
    const row = rowRef.current;
    const [first, last] = [row?.firstElementChild, row?.lastElementChild];
    if (!first || !last) return;
    const observer = new IntersectionObserver((entries) => {
      const sides = entries.map(({ target, isIntersecting }) => [target === first ? 'left' : 'right', !isIntersecting]);
      setMore((previous) => ({ ...previous, ...Object.fromEntries(sides) }));
    }, { root: row, threshold: 0.95 });
    observer.observe(first);
    observer.observe(last);
    return () => observer.disconnect();
  }, [order]);

  /** 真ん中へ寄せる。端で切れたタブを押した時に、その先のタブも見えるようにするため。 */
  const center = (tab: HTMLElement, behavior: ScrollBehavior = 'auto') => {
    const row = rowRef.current;
    row?.scrollTo({ left: tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2, behavior });
  };

  useLayoutEffect(() => {
    const tab = rowRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (tab) center(tab, isPlaced.current ? 'auto' : 'instant');
    isPlaced.current = true;
  }, [current, order]);

  const move = (direction: 1 | -1) => {
    const row = rowRef.current;
    row?.scrollBy({ left: direction * row.clientWidth * 0.7 });
  };

  return (
    <div role="group" aria-label={t('trendTabs')} className="relative flex-shrink-0 border-b border-[var(--border-color)]">
      <div
        ref={rowRef}
        onWheel={({ deltaX, deltaY }) => {
          if (Math.abs(deltaY) > Math.abs(deltaX)) rowRef.current?.scrollBy({ left: deltaY, behavior: 'instant' });
        }}
        className="relative flex gap-2 px-4 py-2 overflow-x-auto scrollbar-hide motion-safe:scroll-smooth"
      >
        {tabs.map((tab) => (
          <button
            key={tab}
            type="button"
            aria-pressed={tab === current}
            onClick={() => onChange(tab)}
            // キーボードで移った時だけ。マウスで押した時に動かすと、離した時には別のタブが下に来ていて、押したことにならない
            onFocus={({ currentTarget }) => currentTarget.matches(':focus-visible') && center(currentTarget)}
            className={`flex-shrink-0 px-3 py-1 rounded-full border text-xs font-bold whitespace-nowrap transition-colors ${
              tab === current
                ? 'border-[var(--theme-color)] bg-[var(--theme-color)] text-white'
                : 'border-[var(--border-color)] text-gray-400 hover:text-white hover:bg-[var(--card-bg-color)]'
            }`}
          >
            {t(tab)}
          </button>
        ))}
      </div>
      {more.left && <More side="left" onClick={() => move(-1)} />}
      {more.right && <More side="right" onClick={() => move(1)} />}
    </div>
  );
};
