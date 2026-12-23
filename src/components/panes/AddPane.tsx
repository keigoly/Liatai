// src/components/panes/AddPane.tsx
// 並べた画面の右に空いた場所。もう 1 つ入る幅になるまでは「もう少し引っ張ってください」、なったら「＋」を出す。
// 出す・隠す、左端の位置、引っ張った割合（--pulled）、足せるようになったか（data-ready）は usePaneLayout が直接書く

import type { Ref } from 'react';
import type { TranslationKey } from '../../i18n/translations';

interface AddPaneProps {
  ref: Ref<HTMLDivElement>;
  t: (key: TranslationKey) => string;
  onAdd: () => void;
}

export const AddPane = ({ ref, t, onAdd }: AddPaneProps) => (
  <div ref={ref} hidden className="group absolute inset-y-0 right-0 overflow-hidden bg-[var(--bg-color)] transition-colors duration-300 [container-type:inline-size]">
    <div className="h-full flex flex-col items-center justify-center gap-3 text-gray-300 group-data-[ready]:hidden">
      {/* 引っ張った分だけ満ちていく輪。満ちると、同じ場所が「＋」になる */}
      <svg viewBox="0 0 56 56" fill="none" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="hidden [@container(min-width:72px)]:block w-14 h-14 flex-shrink-0">
        <circle cx="28" cy="28" r="26" className="stroke-[var(--border-color)]" />
        <circle
          cx="28" cy="28" r="26" pathLength="1" strokeDasharray="1" strokeLinecap="butt" transform="rotate(-90 28 28)"
          style={{ strokeDashoffset: 'calc(1px - var(--pulled) * 1px)' }} className="stroke-[var(--theme-color)]"
        />
        <path d="M17 28h22M22 22l-6 6 6 6M34 22l6 6-6 6" stroke="currentColor" />
      </svg>
      <p className="hidden [@container(min-width:28px)]:block text-sm font-bold whitespace-nowrap [writing-mode:vertical-rl] [@container(min-width:220px)]:[writing-mode:horizontal-tb]">
        {t('pullMore')}
      </p>
    </div>
    <button
      onClick={onAdd}
      className="hidden group-data-[ready]:flex w-full h-full flex-col items-center justify-center gap-3 text-white hover:bg-[var(--card-bg-color)] transition-colors"
    >
      <span className="w-14 h-14 rounded-full bg-[var(--theme-color)] flex items-center justify-center flex-shrink-0">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
      </span>
      <span className="text-xs [@container(min-width:150px)]:text-sm font-bold text-center">{t('addPane')}</span>
    </button>
  </div>
);
