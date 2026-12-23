// src/components/search/XPostCard.tsx
// X の公式 API から取った投稿のカード。X の表示要件に沿って作る:
//   ・投稿者のアイコン・表示名・@ID を必ず出し、プロフィールへリンクする
//   ・本文は変えない（リンクは display_url で見せて t.co へ、@ と # は X へリンクする）
//   ・時刻は投稿へリンクする。X のロゴを添える
//   ・返信・リポスト・いいねを必ず出し、X の画面で行ってもらう
//   ・X 以外の操作（NG に追加など）は投稿に付けない。NG は設定に登録した内容で絞り込む

import { useMemo, useState, type ReactNode } from 'react';
import type { Language, TranslationKey } from '../../i18n/translations';
import type { Tweet, XMedia, XPostDetail } from '../../types/index';
import { compactCount, splitXText } from '../../utils/xApi';
import { RelativeTime } from '../common/RelativeTime';
import { XLogo } from '../common/XLogo';

interface XPostCardProps {
  t: (key: TranslationKey) => string;
  language: Language;
  post: Tweet;
  detail: XPostDetail;
}

/** これより長い投稿は途中までにして「さらに表示」を出す（X と同じ 280 字）。 */
const LONG_POST_LENGTH = 280;

const linkProps = { target: '_blank', rel: 'noopener noreferrer' } as const;

const PostText = ({ t, text, detail }: { t: XPostCardProps['t']; text: string; detail: XPostDetail }) => {
  const parts = useMemo(() => splitXText(text, detail), [text, detail]);
  const [isOpen, setIsOpen] = useState(false);
  const isClamped = text.length > LONG_POST_LENGTH && !isOpen;
  return (
    <>
      <p className={`text-[1em] text-white leading-snug whitespace-pre-wrap break-words ${isClamped ? 'line-clamp-[10]' : ''}`}>
        {parts.map((part, i) =>
          part.href ? (
            <a key={i} href={part.href} {...linkProps} className="text-[#1d9bf0] hover:underline">{part.text}</a>
          ) : (
            part.text
          ),
        )}
      </p>
      {isClamped && (
        <button onClick={() => setIsOpen(true)} className="mt-1 text-[0.9em] text-[#1d9bf0] hover:underline">{t('showMore')}</button>
      )}
    </>
  );
};

const PostMedia = ({ t, media, url }: { t: XPostCardProps['t']; media: XMedia[]; url: string }) => (
  <div className={`mt-3 grid gap-0.5 rounded-lg overflow-hidden border border-gray-700 ${media.length > 1 ? 'grid-cols-2' : ''}`}>
    {media.map((item, i) => (
      <a key={i} href={url} {...linkProps} className="relative block bg-[var(--card-bg-color)]">
        <img
          src={item.imageUrl}
          alt={item.alt ?? t('attachedMedia')}
          loading="lazy"
          className={`w-full object-cover ${media.length > 1 ? 'h-32' : 'max-h-60'}`}
        />
        {item.type !== 'photo' && (
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="w-12 h-12 rounded-full bg-[#1d9bf0] text-white flex items-center justify-center">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
            </span>
          </span>
        )}
      </a>
    ))}
  </div>
);

const Icon = ({ children }: { children: ReactNode }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);

export const XPostCard = ({ t, language, post, detail }: XPostCardProps) => {
  const profileUrl = `https://x.com/${post.handle.slice(1)}`;
  const count = (value: number) => (value > 0 ? compactCount(value, language) : '');
  const actionClass = 'flex items-center gap-1 whitespace-nowrap transition-colors';

  return (
    <article className="border-b border-[var(--border-color)] hover:bg-[var(--card-bg-color)] transition-colors">
      <div className="p-4 flex gap-3">
        <a href={profileUrl} {...linkProps} className="flex-shrink-0 hover:brightness-90 transition-all" tabIndex={-1} aria-hidden="true">
          <img src={post.iconUrl} alt="" className="w-10 h-10 rounded-full object-cover bg-gray-700" />
        </a>

        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-1 mb-0.5">
            <a href={profileUrl} {...linkProps} className="group flex items-baseline gap-1 min-w-0">
              <span className="font-bold text-[1em] text-white truncate group-hover:underline">{post.author}</span>
              <span className="text-[0.9em] text-gray-500 truncate">{post.handle}</span>
            </a>
            <span className="text-[0.9em] text-gray-500">·</span>
            <a
              href={post.url}
              {...linkProps}
              title={new Date(post.createdAt).toLocaleString(language === 'ja' ? 'ja-JP' : 'en-US')}
              className="flex-shrink-0 text-[0.9em] text-gray-500 hover:underline"
            >
              <RelativeTime initialText={post.timestamp} createdAt={post.createdAt} />
            </a>
            <a href={post.url} {...linkProps} title={t('openOnX')} className="ml-auto pl-2 flex-shrink-0 self-center text-gray-300 hover:text-white">
              <XLogo />
            </a>
          </div>

          <PostText t={t} text={post.text} detail={detail} />

          {detail.media.length > 0 &&
            (detail.sensitive ? (
              <a href={post.url} {...linkProps} className="mt-3 block px-4 py-6 rounded-lg border border-gray-700 text-center text-xs text-gray-400 hover:text-white transition-colors">
                {t('sensitiveMedia')}
              </a>
            ) : (
              <PostMedia t={t} media={detail.media} url={post.url} />
            ))}

          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 max-w-[320px] mt-3 text-gray-500 text-xs">
            <a href={`https://x.com/intent/tweet?in_reply_to=${post.id}`} {...linkProps} title={t('reply')} aria-label={t('reply')} className={`${actionClass} hover:text-[#1d9bf0]`}>
              <Icon><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" /></Icon>
              {count(detail.replyCount)}
            </a>
            <a href={`https://x.com/intent/retweet?tweet_id=${post.id}`} {...linkProps} title={t('repost')} aria-label={t('repost')} className={`${actionClass} hover:text-green-400`}>
              <Icon><polyline points="17 1 21 5 17 9" /><path d="M3 11V9a4 4 0 0 1 4-4h14" /><polyline points="7 23 3 19 7 15" /><path d="M21 13v2a4 4 0 0 1-4 4H3" /></Icon>
              {count(detail.repostCount)}
            </a>
            <a href={`https://x.com/intent/like?tweet_id=${post.id}`} {...linkProps} title={t('like')} aria-label={t('like')} className={`${actionClass} hover:text-pink-400`}>
              <Icon><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" /></Icon>
              {count(detail.likeCount)}
            </a>
            <span title={t('views')} className="flex items-center gap-1 whitespace-nowrap">
              <Icon><path d="M5 20v-7M10 20V4M15 20v-10M20 20v-4" /></Icon>
              {count(detail.viewCount)}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
};
