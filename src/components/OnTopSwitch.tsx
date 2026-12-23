// src/components/OnTopSwitch.tsx
// 「最前面」の切り替え。「新しいウィンドウで開く」のウィンドウの、自動更新の隣に出す

import { useSyncExternalStore } from 'react';
import type { TranslationKey } from '../i18n/translations';
import { getPlace, isOnTopWindow, toggleOnTop, watchPlace } from '../utils/newWindow';

interface OnTopSwitchProps {
  t: (key: TranslationKey) => string;
  /** いま横に並んでいる、同じ画面の数。 */
  paneCount: number;
}

export const OnTopSwitch = ({ t, paneCount }: OnTopSwitchProps) => {
  const isMoving = useSyncExternalStore(watchPlace, getPlace) === 'moving';
  const checked = isOnTopWindow !== isMoving;

  return (
    <label className="relative flex items-center cursor-pointer" title={t('alwaysOnTopHint')}>
      {/* 切り替わるまでの間は、もう一度押せないようにする */}
      <input type="checkbox" className="sr-only" aria-label={t('alwaysOnTop')} checked={checked} disabled={isMoving} onChange={() => void toggleOnTop(paneCount)} />
      <span className="hidden [@container(min-width:368px)]:flex items-center gap-2 whitespace-nowrap">
        <span className={`relative w-8 h-5 rounded-full transition-colors ${checked ? 'bg-[var(--theme-color)]' : 'bg-gray-600'}`}>
          <span className={`absolute left-1 top-1 bg-white w-3 h-3 rounded-full transition-transform ${checked ? 'translate-x-3' : ''}`} />
        </span>
        {t('alwaysOnTop')}
      </span>
      {/* 文字の入らない幅では、ピンの印だけにする */}
      <svg
        viewBox="0 0 24 24" fill={checked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
        className={`[@container(min-width:368px)]:hidden w-7 h-7 p-1.5 rounded-full hover:bg-[var(--bg-color)] transition-colors ${checked ? 'text-[var(--theme-color)]' : 'text-gray-400'}`}
      >
        <path d="M12 17v5M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z" />
      </svg>
    </label>
  );
};
