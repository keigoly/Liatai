// src/components/search/ShareLink.tsx
// いま出ている過去のポストを、1 つのリンクにして渡す小窓。リンクに入るのは、ポストの番号だけ

import { useEffect, useId, useRef, useState } from 'react';
import { SHARE } from '../../constants/index';
import type { PastPostsState } from '../../hooks/usePastPosts';
import type { Language, TranslationKey } from '../../i18n/translations';
import type { Tweet } from '../../types/index';
import { packIds } from '../../utils/shareLink';

interface ShareLinkProps {
  t: (key: TranslationKey) => string;
  language: Language;
  /** いま出ているポスト（タブと NG 設定に合う分）。新しい順で、1 件以上ある。 */
  posts: Tweet[];
  /** 期間の中で、まだ読み込んでいない件数。 */
  left: number;
  status: PastPostsState['status'];
  onLoadMore: (count: number) => void;
  onClose: () => void;
}

export const ShareLink = ({ t, language, posts, left, status, onLoadMore, onClose }: ShareLinkProps) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const copyRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const [lastCopy, setLastCopy] = useState<{ url: string; isDone: boolean } | null>(null);

  useEffect(() => {
    if (!dialogRef.current?.open) dialogRef.current?.showModal();
    copyRef.current?.focus();
  }, []);

  const shared = posts.slice(0, SHARE.MAX_POSTS);
  const url = SHARE.URL + packIds(shared.map(({ id }) => id));
  const room = Math.min(left, SHARE.MAX_POSTS - shared.length);
  // 続きを読み込んでリンクが変わったら、コピーし直してもらう
  const copy = lastCopy?.url === url ? lastCopy : null;
  const fill = (key: TranslationKey, n: number) =>
    t(key).replace('{total}', posts.length.toLocaleString(language)).replace('{n}', n.toLocaleString(language));
  const copyUrl = () => {
    navigator.clipboard.writeText(url).then(() => setLastCopy({ url, isDone: true }), () => setLastCopy({ url, isDone: false }));
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      closedby="any"
      onClose={onClose}
      className="open:flex flex-col w-[min(400px,100%-24px)] max-w-none max-h-[calc(100%-24px)] m-auto p-0 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-color)] text-white shadow-2xl backdrop:bg-black/70"
    >
      <h2 id={titleId} className="flex-shrink-0 px-5 pt-5 pb-2 text-[1.25em] font-bold">{t('shareLink')}</h2>
      <div className="flex-1 min-h-0 overflow-y-auto px-5 pb-5 text-[0.87em] leading-relaxed">
        <p className="text-[1.15em]">{fill(posts.length > shared.length ? 'shareLeadOver' : 'shareLead', shared.length)}</p>
        {posts.length + left > SHARE.MAX_POSTS && <p className="mt-1 text-gray-300">{fill('shareLimit', SHARE.MAX_POSTS)}</p>}
        {room > 0 && (
          <div className="mt-2 flex items-center gap-2 text-gray-300">
            {status === 'failed' && t('pastFailed')}
            <button type="button" disabled={status === 'loading'} onClick={() => onLoadMore(room)} className="flex-shrink-0 px-3 py-1 rounded-full border border-[var(--border-color)] text-white hover:bg-[var(--card-bg-color)] disabled:text-gray-400 disabled:hover:bg-transparent transition-colors">
              {status === 'loading' ? t('loading') : status === 'failed' ? t('retry') : fill('loadBulk', room)}
            </button>
          </div>
        )}
        <ul className="mt-3 pl-4 list-disc space-y-1 text-gray-300">
          <li>{t('shareIdsOnly')}</li>
          <li>{t('shareAnyone')}</li>
          <li>{t('shareGone')}</li>
        </ul>
        {copy?.isDone === false && (
          <label className="block mt-4">
            {t('shareCopyFailed')}
            <input readOnly value={url} onFocus={(e) => e.target.select()} className="mt-1 w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--card-bg-color)]" />
          </label>
        )}
      </div>
      <p role="status" className="sr-only">{copy?.isDone && t('shareCopied')}</p>
      <div className="flex-shrink-0 flex items-center gap-4 px-5 py-3 border-t border-[var(--border-color)] text-[0.87em]">
        <button type="button" onClick={() => dialogRef.current?.close()} className="mr-auto text-gray-400 hover:text-white transition-colors">{t('shareClose')}</button>
        {copy?.isDone && <a href={url} target="_blank" rel="noopener noreferrer" className="text-gray-300 hover:text-white underline underline-offset-2">{t('shareOpen')}</a>}
        <button ref={copyRef} type="button" onClick={copyUrl} className="flex-shrink-0 px-5 py-2 rounded-full bg-[var(--theme-color)] text-white font-bold hover:brightness-90 transition-all">
          {t(copy?.isDone ? 'shareCopied' : 'shareCopy')}
        </button>
      </div>
    </dialog>
  );
};
