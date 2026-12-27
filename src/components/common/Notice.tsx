// src/components/common/Notice.tsx
// 読み込めなかったことの案内と、案内の中のボタン

import { useState, type ReactNode } from 'react';
import type { TranslationKey } from '../../i18n/translations';
import { toClock } from '../../utils/period';

export const NoticeButton = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <button type="button" onClick={onClick} className="px-4 py-2 rounded-full text-sm font-bold border border-[var(--border-color)] text-white hover:bg-[var(--card-bg-color)] transition-colors">
    {children}
  </button>
);

interface LoadFailedProps {
  t: (key: TranslationKey) => string;
  message?: TranslationKey;
  onRetry: () => void;
}

/** 一覧の場所に出す、読み込みの失敗と再試行。 */
export const LoadFailed = ({ t, message = 'loadFailed', onRetry }: LoadFailedProps) => (
  <div role="alert" className="px-6 py-8 text-center text-sm text-gray-400 leading-relaxed">
    {t(message)}
    <div className="mt-4 flex flex-wrap justify-center gap-2">
      <NoticeButton onClick={onRetry}>{t('retry')}</NoticeButton>
    </div>
  </div>
);

interface RefreshStalledProps {
  t: (key: TranslationKey) => string;
  /** 最後に取れた時刻（ミリ秒）。 */
  since: number;
  onRetry: () => Promise<void>;
}

/** 一覧は出ているのに、新しい分が取れていないことの知らせ。取れたら消えるので、小さく出す。 */
export const RefreshStalled = ({ t, since, onRetry }: RefreshStalledProps) => {
  const [isRetrying, setIsRetrying] = useState(false);
  const retry = async () => {
    setIsRetrying(true);
    await onRetry();
    setIsRetrying(false);
  };
  return (
    <div role="status" className="flex items-center justify-between gap-3 px-4 py-1.5 border-b border-[var(--border-color)] bg-[var(--card-bg-color)] text-xs text-white">
      <span>{t('refreshStalled').replace('{time}', toClock(new Date(since)))}</span>
      <button type="button" onClick={() => void retry()} disabled={isRetrying} className="flex-shrink-0 font-bold text-[var(--theme-color)] hover:underline disabled:text-gray-400 disabled:no-underline">
        {t(isRetrying ? 'loading' : 'retry')}
      </button>
    </div>
  );
};
