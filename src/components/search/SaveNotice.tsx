// src/components/search/SaveNotice.tsx
// 表示したポストを保存することの案内。最初に検索した時に、1 回だけ出す（前の版から更新した人にも、初めて使う人にも）

import { PAST } from '../../constants/index';
import type { TranslationKey } from '../../i18n/translations';
import { NoticeButton } from '../common';

interface SaveNoticeProps {
  t: (key: TranslationKey) => string;
  onOpenSettings: () => void;
  onClose: () => void;
}

export const SaveNotice = ({ t, onOpenSettings, onClose }: SaveNoticeProps) => (
  <div role="status" className="px-4 py-3 border-b border-[var(--border-color)] bg-[var(--card-bg-color)] text-xs text-white leading-relaxed">
    {t('savePostsNote').replace('{n}', String(PAST.DAYS))}
    <div className="mt-2 flex justify-end gap-2">
      <NoticeButton onClick={onOpenSettings}>{t('changeInSettings')}</NoticeButton>
      <NoticeButton onClick={onClose}>{t('ok')}</NoticeButton>
    </div>
  </div>
);
