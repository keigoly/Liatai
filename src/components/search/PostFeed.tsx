// src/components/search/PostFeed.tsx
// 検索結果の一覧（読み込み中の枠・取れなかった時の案内・投稿・もっと見る）

import { useAutoAnimate } from '@formkit/auto-animate/react';
import type { SourceFeed } from '../../hooks/useSourceFeed';
import type { UseTweetsState } from '../../hooks/useTweets';
import type { XAccess } from '../../hooks/useXAccess';
import type { XFeedState } from '../../hooks/useXFeed';
import type { Language, TranslationKey } from '../../i18n/translations';
import type { NgSettings, SourceMode, TabType } from '../../types/index';
import { xSearchPageUrl } from '../../utils/xApi';
import { Notice, NoticeButton } from '../common/Notice';
import { PostListSkeleton } from '../common/Skeleton';
import { XNotice } from '../common/XNotice';
import { LoadMore } from './LoadMore';
import { TweetCard } from './TweetCard';
import { XPostCard } from './XPostCard';

interface PostFeedProps {
  t: (key: TranslationKey) => string;
  language: Language;
  source: SourceMode;
  keyword: string;
  feed: SourceFeed;
  yahoo: UseTweetsState;
  x: XFeedState;
  xAccess: XAccess;
  activeTab: TabType;
  ngSettings: NgSettings;
  openMenuId: string | null;
  onMenuToggle: (id: string | null) => void;
  onHashtagClick: (tag: string) => void;
  onAddNgUser: (handle: string) => void;
  onOpenXSettings: () => void;
}

export const PostFeed = ({
  t, language, source, keyword, feed, yahoo, x, xAccess, activeTab, ngSettings,
  openMenuId, onMenuToggle, onHashtagClick, onAddNgUser, onOpenXSettings,
}: PostFeedProps) => {
  const [listRef] = useAutoAnimate<HTMLDivElement>({ duration: 500, easing: 'ease-out' });
  const posts = yahoo.filterTweets(feed.posts, activeTab, ngSettings);

  // 両方の時は、片方が取れなくても、取れた方の投稿はそのまま出す
  const hasXProblem = source !== 'yahoo' && (xAccess.missing !== null || x.failure !== null);
  const hasYahooProblem = source !== 'x' && yahoo.loadFailed && !yahoo.isTweetLoading && yahoo.tweets.length === 0;
  const isNothingLoaded = source === 'yahoo' ? hasYahooProblem : source === 'x' ? hasXProblem : hasYahooProblem && hasXProblem;

  // X は 1 回に 10 件ずつなので、絞り込みで 1 件も残らないことがある。その時も、続きは取れるようにする
  const canLoadMore = posts.length > 0 || (source !== 'yahoo' && feed.posts.length > 0 && feed.hasMore);

  const xNotice = (failure: XFeedState['failure'], onRetry: () => void) => (
    <XNotice t={t} access={xAccess} failure={failure} openUrl={xSearchPageUrl(keyword)} onRetry={onRetry} onOpenSettings={onOpenXSettings} />
  );

  return (
    <>
      {hasXProblem && xNotice(x.failure, () => void x.refresh())}
      {hasYahooProblem && (
        <Notice actions={<NoticeButton onClick={() => void yahoo.loadTweets(false)}>{t('retry')}</NoticeButton>}>
          {t('loadFailed')}
        </Notice>
      )}
      {feed.isLoading && <PostListSkeleton label={t('loading')} />}

      <div key={feed.listKey} ref={listRef} className="flex flex-col" style={{ animation: 'tweet-list-in 0.5s ease-out' }}>
        {posts.map((post) =>
          post.x ? (
            <XPostCard key={post.id} t={t} language={language} post={post} detail={post.x} />
          ) : (
            <TweetCard
              key={post.id}
              tweet={post}
              activeTab={activeTab}
              isMenuOpen={openMenuId === post.id}
              onMenuToggle={onMenuToggle}
              onHashtagClick={onHashtagClick}
              onAddNgUser={onAddNgUser}
            />
          ),
        )}
      </div>

      {!feed.isLoading && !isNothingLoaded && posts.length === 0 && (
        <p className="text-center py-20 text-gray-500 text-sm">{t('noTweetsFound')}</p>
      )}
      {!feed.isLoading && canLoadMore && (
        <>
          {source !== 'x' && yahoo.loadMoreFailed && (
            <Notice actions={<NoticeButton onClick={() => void yahoo.loadMoreTweets()}>{t('retry')}</NoticeButton>}>
              {t('loadFailed')}
            </Notice>
          )}
          {x.moreFailure && xNotice(x.moreFailure, () => void x.loadMore())}
          <LoadMore t={t} hasMore={feed.hasMore} isLoading={feed.isLoadingMore} onClick={feed.loadMore} />
        </>
      )}
    </>
  );
};
