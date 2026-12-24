// src/components/SavedPosts.tsx
// 設定の「表示したポストの保存」の、保存したポストの件数と操作（読み込む・書き出す・すべて消す）

import { useEffect, useState, type ReactNode } from 'react';
import { PAST, POST_LOG } from '../constants/index';
import type { Language, TranslationKey } from '../i18n/translations';
import { clearLog, countLog, exportLog, importLog } from '../lib/postLog';
import { dayOf } from '../utils/period';

interface RowProps {
  label: string;
  note?: string;
  /** ボタンの中身。 */
  children: ReactNode;
  isDanger?: boolean;
  disabled: boolean;
  onClick: () => void;
}

const Row = ({ label, note, children, isDanger, disabled, onClick }: RowProps) => (
  <div className="flex justify-between items-center gap-3">
    <div className="min-w-0">
      <div className="text-sm font-bold text-white">{label}</div>
      {note && <div className="text-xs text-gray-500">{note}</div>}
    </div>
    <button
      type="button" onClick={onClick} disabled={disabled}
      className={`flex-shrink-0 px-3 py-1.5 rounded-lg border text-xs font-bold hover:text-white transition-colors disabled:opacity-40 disabled:pointer-events-none ${
        isDanger ? 'border-red-500 text-red-500 hover:bg-red-500' : 'border-[var(--theme-color)] text-[var(--theme-color)] hover:bg-[var(--theme-color)]'
      }`}
    >
      {children}
    </button>
  </div>
);

export const SavedPosts = ({ t, language }: { t: (key: TranslationKey) => string; language: Language }) => {
  /** 保存した件数。数えている間は undefined、読み出せなければ null。 */
  const [count, setCount] = useState<number | null>();
  /** 読み込んだ件数。読み込んでいない時は無い。 */
  const [importedCount, setImportedCount] = useState<number>();
  const [isExporting, setIsExporting] = useState(false);
  const [message, setMessage] = useState('');
  const isBusy = importedCount !== undefined || isExporting;

  const fill = (key: TranslationKey, n: number) =>
    t(key).replace('{n}', n.toLocaleString(language)).replace('{size}', Math.ceil(n * POST_LOG.POST_BYTES / 1e6).toLocaleString(language));
  const fail = (key: TranslationKey) => (error: unknown) => {
    console.error(`${key}:`, error);
    setMessage(t(key));
  };

  // 開いている間も、検索が進めば増えていく。押すたびに数え直せば足りる
  const refresh = () => countLog().then(setCount, (error) => {
    console.error('Failed to count saved posts:', error);
    setCount(null);
  });
  useEffect(() => { void refresh(); }, []);

  const importFrom = async (file: File) => {
    setMessage('');
    setImportedCount(0);
    await importLog(file, setImportedCount).then((n) => setMessage(fill('importedPosts', n)), fail('importPostsFailed'));
    setImportedCount(undefined);
    void refresh();
  };
  const pickFile = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.jsonl';
    input.onchange = () => { if (input.files?.[0]) void importFrom(input.files[0]); };
    input.click();
  };

  const download = (file: Blob) => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = `riatai_posts_${dayOf(Date.now())}.jsonl`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 60000); // 大きなファイルでも、受け取り終わるまで残しておく
  };
  const exportAll = async () => {
    setMessage('');
    setIsExporting(true);
    await exportLog().then(download, fail('exportPostsFailed'));
    setIsExporting(false);
  };

  const deleteAll = async () => {
    if (!confirm(t('confirmDeletePosts').replace('{n}', String(PAST.DAYS)))) return;
    setMessage('');
    await clearLog().catch(fail('deletePostsFailed'));
    void refresh();
  };

  return (
    <>
      <div className="border-y border-[var(--border-color)] py-3 text-xs text-gray-400">
        <div className="text-sm text-white">
          {t('savedPosts')}: {count === undefined ? '…' : count === null ? t('savedPostsUnreadable') : fill('savedPostsSize', count)}
        </div>
        <p className="mt-1 leading-relaxed">{fill('savedPostsLimit', POST_LOG.MAX_POSTS)}</p>
        {message && <p role="status" className="mt-2 text-white">{message}</p>}
      </div>
      <Row label={t('importPosts')} note={t('importPostsNote')} disabled={isBusy} onClick={pickFile}>
        {importedCount === undefined ? t('import') : fill('importingPosts', importedCount)}
      </Row>
      <Row label={t('exportPosts')} note={t('exportPostsNote')} disabled={isBusy || !count} onClick={() => void exportAll()}>
        {t('export')}
      </Row>
      {/* 読み出せない時も、消せば使い直せる */}
      <Row label={t('deletePosts')} isDanger disabled={isBusy || (!count && count !== null)} onClick={() => void deleteAll()}>
        {t('deleteAll')}
      </Row>
    </>
  );
};
