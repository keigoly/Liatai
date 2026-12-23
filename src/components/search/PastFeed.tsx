// src/components/search/PastFeed.tsx
// 過去のポストの一覧（件数と読み込みの操作・投稿・もっと見る）。検索ワードか期間が変わったら、key を変えて作り直す

import { memo, useEffect, useRef, useState, type RefObject } from 'react';
import { LOAD_MORE_COUNT, PAST } from '../../constants/index';
import { usePastPosts } from '../../hooks/usePastPosts';
import type { Language, TranslationKey } from '../../i18n/translations';
import type { PostPeriod, TabType, Tweet } from '../../types/index';
import { Notice, NoticeButton } from '../common/Notice';
import { PostListSkeleton } from '../common/Skeleton';
import { LoadMore } from './LoadMore';
import { TweetCard } from './TweetCard';

interface CardHandlers {
  onMenuToggle: (id: string | null) => void;
  onHashtagClick: (tag: string) => void;
  onAddNgUser: (handle: string) => void;
}

interface PastBlockProps {
  posts: Tweet[];
  filter: (posts: Tweet[]) => Tweet[];
  activeTab: TabType;
  /** 最初の束。空白のコマを作らないように、初めから中身を出す。 */
  isFirst: boolean;
  /** この束の中で、メニューを開いている投稿。 */
  openMenuId: string | null;
  handlers: RefObject<CardHandlers>;
  scrollRef: RefObject<HTMLDivElement | null>;
}

/** 投稿の束。何万件にもなるので、中身の変わらない束は描き直さず、見えている所から遠い束は、中身を外して高さだけを残す。 */
const PastBlock = memo(({ posts, filter, activeTab, isFirst, openMenuId, handlers, scrollRef }: PastBlockProps) => {
  const shown = filter(posts);
  const blockRef = useRef<HTMLDivElement>(null);
  // postHeight は、1 件あたりの高さ。中身を外す時に測り、まだ 1 度も出していなければ、画像のある投稿と無い投稿の間くらいとみなす
  const [{ isNear, postHeight }, setPlace] = useState({ isNear: isFirst, postHeight: 150 });
  useEffect(() => {
    const block = blockRef.current;
    if (!block) return;
    // 上下に 4 画面分の余裕を持たせて、見える前に中身を戻しておく（画像も読み込んで、高さを決めておく）
    const observer = new IntersectionObserver((entries) => {
      const { isIntersecting, boundingClientRect: { height } } = entries[entries.length - 1];
      const count = block.childElementCount;
      setPlace((place) => ({ isNear: isIntersecting, postHeight: count > 0 ? height / count : place.postHeight }));
    }, { root: scrollRef.current, rootMargin: '400% 0px' });
    observer.observe(block);
    return () => observer.disconnect();
  }, [scrollRef]);

  return (
    <div ref={blockRef} style={isNear ? undefined : { height: shown.length * postHeight }}>
      {isNear && shown.map((post) => (
        <TweetCard
          key={post.id}
          tweet={post}
          activeTab={activeTab}
          isMenuOpen={openMenuId === post.id}
          onMenuToggle={(id) => handlers.current.onMenuToggle(id)}
          onHashtagClick={(tag) => handlers.current.onHashtagClick(tag)}
          onAddNgUser={(handle) => handlers.current.onAddNgUser(handle)}
        />
      ))}
    </div>
  );
});

interface PastFeedProps extends CardHandlers {
  t: (key: TranslationKey) => string;
  language: Language;
  keyword: string;
  period: PostPeriod;
  /** 取りに行ってよい（画面が出ていて、順番を待ち終わっている）。 */
  isReady: boolean;
  activeTab: TabType;
  /** タブと NG 設定に合う投稿だけにする。 */
  filter: (posts: Tweet[]) => Tweet[];
  openMenuId: string | null;
  isScrolled: boolean;
  /** 一覧をスクロールする場所。 */
  scrollRef: RefObject<HTMLDivElement | null>;
}

const ROW_BUTTON = 'flex-shrink-0 px-2.5 py-1 rounded-full border border-[var(--border-color)] text-white hover:bg-[var(--bg-color)] transition-colors';

export const PastFeed = ({
  t, language, keyword, period, isReady, activeTab, filter, openMenuId, isScrolled, scrollRef, onMenuToggle, onHashtagClick, onAddNgUser,
}: PastFeedProps) => {
  const { list: { blocks, count, left }, status, isSaved, loadMore, stop } = usePastPosts({ keyword, period, isReady });
  const isLoading = status === 'loading';
  const total = count + left;
  const hasShown = blocks.some((posts) => filter(posts).length > 0);
  const fill = (key: TranslationKey, n: number) =>
    t(key).replace('{total}', total.toLocaleString(language)).replace('{n}', n.toLocaleString(language));

  // 検索欄に 1 文字入れるたびに全部の束を描き直さないように、押された時の処理は ref で渡す
  const handlers = useRef<CardHandlers>({ onMenuToggle, onHashtagClick, onAddNgUser });
  useEffect(() => {
    handlers.current = { onMenuToggle, onHashtagClick, onAddNgUser };
  });

  const loadRest = () => loadMore(PAST.BULK_COUNT);
  // 何万件もの上を滑らせると、途中の束の中身が間に合わない。一気に戻る
  const scrollToTop = () => scrollRef.current?.scrollTo({ top: 0 });
  const failure = (retry: () => void) => (
    <Notice actions={<NoticeButton onClick={retry}>{t('retry')}</NoticeButton>}>{t('loadFailed')}</Notice>
  );

  return (
    <>
      {(isLoading || total > 0) && (
        // 投稿のメニューとそのボタンは z-50。ふだんは一覧ごと区切って（isolate）、この行や、検索欄の候補の下に収める。
        // メニューを開いている間は区切りを外し、外側を押すと閉じる幕（App の z-40）より手前に出す。この行はさらに手前に出し、押したことは幕へ通す
        <div className={`sticky top-0 flex items-center gap-2 h-9 px-4 bg-[var(--card-bg-color)] border-b border-[var(--border-color)] text-xs text-gray-400 ${openMenuId ? 'z-[51] pointer-events-none' : 'z-10'}`}>
          <span className="flex-1 truncate">
            {status === 'failed' ? t('pastFailed') : total > 0 && fill(left > 0 ? 'pastCount' : 'pastCountAll', count)}
          </span>
          {count > 0 && isLoading && <button type="button" onClick={stop} className={ROW_BUTTON}>{t('stopLoading')}</button>}
          {left > 0 && !isLoading && (
            <button type="button" onClick={loadRest} className={ROW_BUTTON}>
              {status === 'failed' ? t('retry') : left > PAST.BULK_COUNT ? fill('loadBulk', PAST.BULK_COUNT) : t('loadRest')}
            </button>
          )}
          {isScrolled && (
            <button type="button" onClick={scrollToTop} title={t('toTop')} aria-label={t('toTop')} className="flex-shrink-0 -mr-2 p-1.5 rounded-full hover:text-white hover:bg-[var(--bg-color)] transition-colors">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
            </button>
          )}
          {count > 0 && isLoading && (
            <div className="absolute left-0 bottom-0 h-0.5 bg-[var(--theme-color)] transition-[width]" style={{ width: `${(count / total) * 100}%` }} />
          )}
        </div>
      )}

      {total === 0 && isLoading && <PostListSkeleton label={t('loading')} />}
      {total === 0 && status === 'failed' && failure(() => loadMore(PAST.FIRST_COUNT))}
      {total === 0 && status === 'idle' && <p className="text-center py-20 text-gray-500 text-sm">{t(isSaved ? 'noSavedPosts' : 'noPastPosts')}</p>}

      {total > 0 && (
        <>
          {isSaved && <p className="px-4 py-3 border-b border-[var(--border-color)] text-xs leading-relaxed text-gray-400">{t('savedNote')}</p>}
          {/* タブを替えたら、束ごと作り直す（1 件も合わずに縮んでいた束が、一度に中身を出さないように） */}
          <div key={activeTab} className={openMenuId ? undefined : 'isolate'} style={{ animation: 'tweet-list-in 0.5s ease-out' }}>
            {blocks.map((posts, index) => (
              <PastBlock
                key={posts[0].id}
                isFirst={index === 0}
                posts={posts}
                filter={filter}
                activeTab={activeTab}
                openMenuId={openMenuId && posts.some(({ id }) => id === openMenuId) ? openMenuId : null}
                handlers={handlers}
                scrollRef={scrollRef}
              />
            ))}
          </div>
          {!hasShown && <p className="text-center py-20 text-gray-500 text-sm">{t('noTweetsFound')}</p>}
          {status === 'failed' && failure(() => loadMore(LOAD_MORE_COUNT))}
          {(hasShown || left > 0) && <LoadMore t={t} hasMore={left > 0} isLoading={isLoading} onClick={() => loadMore(LOAD_MORE_COUNT)} />}
        </>
      )}
    </>
  );
};
