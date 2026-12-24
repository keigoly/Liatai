// src/components/common/Notice.tsx
// 読み込めなかったことの案内と、案内の中のボタン

import type { ReactNode } from 'react';
import type { TranslationKey } from '../../i18n/translations';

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
