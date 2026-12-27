// src/components/WhatsNew.tsx
// 新しい版になった後、最初に開いた時に出す更新内容。閉じるまでは、開くたびに出す

import { useEffect, useId, useRef } from 'react';
import { RELEASES_URL } from '../constants/index';
import type { ReleaseNote } from '../i18n/releaseNotes';
import type { Language, TranslationKey } from '../i18n/translations';

interface WhatsNewProps {
  t: (key: TranslationKey) => string;
  language: Language;
  /** 新しい順。1 つ以上ある。 */
  notes: ReleaseNote[];
  onClose: () => void;
}

export const WhatsNew = ({ t, language, notes, onClose }: WhatsNewProps) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!dialogRef.current?.open) dialogRef.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      className="open:flex flex-col w-[min(440px,100%-24px)] max-w-none max-h-[calc(100%-24px)] m-auto p-0 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-color)] text-white shadow-2xl backdrop:bg-black/70"
    >
      <h2 id={titleId} className="flex-shrink-0 px-5 pt-5 pb-3 text-[1.25em] font-bold">
        {t('whatsNewTitle').replace('{version}', notes[0].version)}
      </h2>
      {/* 開いた時は、ここに合わせる（矢印キーで読み進められ、Enter を押しても閉じない） */}
      <div tabIndex={0} className="flex-1 min-h-0 overflow-y-auto px-5 pb-4 focus:outline-none">
        {notes.map(({ version, items }, i) => (
          <section key={version} className="mt-6 first:mt-0">
            {i > 0 && <h3 className="mb-3 pt-4 border-t border-[var(--border-color)] text-[1em] font-bold text-gray-300">{t('whatsNewBefore').replace('{version}', version)}</h3>}
            <ul className="space-y-3">
              {items.map(({ [language]: { title, text } }) => (
                <li key={title}>
                  <p className="text-[1em] font-bold leading-snug">{title}</p>
                  <p className="mt-0.5 text-[0.87em] text-gray-300 leading-relaxed">{text}</p>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="flex-shrink-0 flex items-center justify-between gap-3 px-5 py-3 border-t border-[var(--border-color)]">
        <a href={RELEASES_URL} target="_blank" rel="noopener noreferrer" className="text-[0.87em] text-gray-400 hover:text-white underline underline-offset-2">
          {t('whatsNewAll')}
        </a>
        <button type="button" onClick={() => dialogRef.current?.close()} className="flex-shrink-0 px-5 py-2 rounded-full bg-[var(--theme-color)] text-white text-[0.93em] font-bold hover:brightness-90 transition-all">
          {t('whatsNewClose')}
        </button>
      </div>
    </dialog>
  );
};
