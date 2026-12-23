// src/components/home/XTrendList.tsx
// X のトレンドの一覧（X のサイトと同じ「順位・日本のトレンド / 語 / ポスト数」の並び）

import type { XAccess } from '../../hooks/useXAccess';
import type { XTrendsState } from '../../hooks/useXTrends';
import type { Language, TranslationKey } from '../../i18n/translations';
import { compactCount, X_TRENDS_PAGE_URL } from '../../utils/xApi';
import { TrendListSkeleton } from '../common/Skeleton';
import { XLogo } from '../common/XLogo';
import { XNotice } from '../common/XNotice';

interface XTrendListProps {
  t: (key: TranslationKey) => string;
  language: Language;
  trends: XTrendsState;
  access: XAccess;
  onTrendClick: (name: string) => void;
  onOpenSettings: () => void;
}

export const XTrendList = ({ t, language, trends, access, onTrendClick, onOpenSettings }: XTrendListProps) => {
  const { items, isLoading, failure, refresh } = trends;
  const isEmpty = items.length === 0;

  return (
    <div className="pb-10">
      <div className="flex items-center gap-2 px-4 py-3 border-b border-[var(--border-color)] text-white">
        <XLogo />
        <h2 className="flex-1 font-bold text-[1em]">{t('xTrendsInJapan')}</h2>
        {!access.missing && (
          <button
            onClick={refresh}
            disabled={isLoading}
            title={t('refresh')}
            aria-label={t('refresh')}
            className="p-1.5 rounded-full text-gray-400 hover:text-white hover:bg-[var(--card-bg-color)] disabled:opacity-60 transition-colors"
          >
            <svg className={isLoading ? 'animate-spin motion-reduce:animate-none' : ''} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8" /><path d="M21 3v5h-5" /></svg>
          </button>
        )}
      </div>

      {(access.missing || failure) && (
        <XNotice t={t} access={access} failure={failure} openUrl={X_TRENDS_PAGE_URL} onRetry={refresh} onOpenSettings={onOpenSettings} />
      )}
      {isEmpty && isLoading && <TrendListSkeleton label={t('loading')} />}
      {isEmpty && !isLoading && !access.missing && !failure && (
        <p className="text-center py-20 text-gray-500 text-sm">{t('noTrends')}</p>
      )}

      {!access.missing && items.map((item) => (
        <button
          key={item.rank}
          onClick={() => onTrendClick(item.keyword)}
          className="block w-full text-left px-4 py-3 border-b border-[var(--border-color)] hover:bg-[var(--card-bg-color)] transition-colors"
        >
          <span className="block text-[0.8em] text-gray-500">{item.rank} · {t('trendingInJapan')}</span>
          <span className="block font-bold text-[1em] text-white leading-snug break-words">{item.keyword}</span>
          {item.postCount && (
            <span className="block mt-0.5 text-[0.8em] text-gray-500">
              {t('trendPosts').replace('{n}', compactCount(item.postCount, language))}
            </span>
          )}
        </button>
      ))}
    </div>
  );
};
