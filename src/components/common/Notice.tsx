// src/components/common/Notice.tsx
// 一覧の場所に出す案内（読み込みの失敗・必要な設定など）と、そこから取れる行動

import type { ReactNode } from 'react';

export const Notice = ({ children, actions }: { children: ReactNode; actions?: ReactNode }) => (
  <div role="alert" className="px-6 py-8 text-center text-sm text-gray-400 leading-relaxed">
    {children}
    {actions && <div className="mt-4 flex flex-wrap justify-center gap-2">{actions}</div>}
  </div>
);

const actionClass =
  'px-4 py-2 rounded-full text-sm font-bold border border-[var(--border-color)] text-white hover:bg-[var(--card-bg-color)] transition-colors';

export const NoticeButton = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <button type="button" onClick={onClick} className={actionClass}>{children}</button>
);

export const NoticeLink = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className={actionClass}>{children}</a>
);
