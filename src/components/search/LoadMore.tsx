// src/components/search/LoadMore.tsx
// 一覧の終わりに出す「もっと見る」ボタン。続きが無ければその旨を出す

import type { TranslationKey } from '../../i18n/translations';

interface LoadMoreProps {
  t: (key: TranslationKey) => string;
  hasMore: boolean;
  isLoading: boolean;
  onClick: () => void;
}

export const LoadMore = ({ t, hasMore, isLoading, onClick }: LoadMoreProps) =>
  hasMore ? (
    <div className="flex justify-center py-6">
      <button
        onClick={onClick}
        disabled={isLoading}
        className="px-16 py-3 border border-[var(--border-color)] rounded-sm text-[#8b98a5] text-[15px] font-medium hover:bg-[var(--card-bg-color)] transition-colors disabled:opacity-50"
      >
        {isLoading ? (
          <div className="flex items-center justify-center gap-2">
            <div className="animate-spin h-4 w-4 border-2 border-[var(--theme-color)] rounded-full border-t-transparent"></div>
            <span>{t('loading')}</span>
          </div>
        ) : (
          <span>{t('loadMore')}</span>
        )}
      </button>
    </div>
  ) : (
    <div className="text-center py-6 text-gray-500 text-xs">{t('noMorePosts')}</div>
  );
