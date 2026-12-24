// src/components/search/AskToSave.tsx
// 表示したポストを保存してよいかを尋ねる。最初に検索した時から、選ぶまで出す（前の版から更新した人にも、初めて使う人にも）

import { PAST } from '../../constants/index';
import type { TranslationKey } from '../../i18n/translations';
import { NoticeButton } from '../common';

interface AskToSaveProps {
  t: (key: TranslationKey) => string;
  onAnswer: (savesPosts: boolean) => void;
}

export const AskToSave = ({ t, onAnswer }: AskToSaveProps) => (
  <div role="status" className="px-4 py-3 border-b border-[var(--border-color)] bg-[var(--card-bg-color)] text-xs text-white leading-relaxed">
    <p className="mb-1 text-sm font-bold">{t('askSavePosts')}</p>
    <p>{t('savePostsNote').replace('{n}', String(PAST.DAYS))}{t('askSavePostsLater')}</p>
    <div className="mt-2 flex justify-end gap-2">
      <NoticeButton onClick={() => onAnswer(false)}>{t('askSavePostsNo')}</NoticeButton>
      <NoticeButton onClick={() => onAnswer(true)}>{t('askSavePostsYes')}</NoticeButton>
    </div>
  </div>
);
