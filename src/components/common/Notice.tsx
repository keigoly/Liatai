// src/components/common/Notice.tsx
// 一覧の場所に出す案内（読み込みの失敗など）と、そこから取れる行動

import type { ReactNode } from 'react';

export const Notice = ({ children, actions }: { children: ReactNode; actions?: ReactNode }) => (
  <div role="alert" className="px-6 py-8 text-center text-sm text-gray-400 leading-relaxed">
    {children}
    {actions && <div className="mt-4 flex flex-wrap justify-center gap-2">{actions}</div>}
  </div>
);

export const NoticeButton = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <button type="button" onClick={onClick} className="px-4 py-2 rounded-full text-sm font-bold border border-[var(--border-color)] text-white hover:bg-[var(--card-bg-color)] transition-colors">
    {children}
  </button>
);
