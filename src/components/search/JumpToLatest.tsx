// src/components/search/JumpToLatest.tsx
// 「最新のポストへ (N件)」ボタン

import type { TranslationKey } from '../../i18n/translations';

interface JumpToLatestProps {
  t: (key: TranslationKey) => string;
  count: number;
  onClick: () => void;
}

export const JumpToLatest = ({ t, count, onClick }: JumpToLatestProps) => (
  <button onClick={onClick} className="pointer-events-auto bg-[var(--theme-color)] text-white font-bold text-sm px-4 py-2 rounded-full shadow-lg hover:brightness-110 transition-all transform hover:scale-105 active:scale-95 flex items-center gap-2">
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
    <span>{t('jumpToLatest')} {count > 0 ? t('postCount').replace('{n}', String(count)) : ''}</span>
  </button>
);
