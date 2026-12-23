// src/components/search/PostFeed.tsx
// 検索結果の一覧（読み込み中の枠・取れなかった時の案内・投稿・もっと見る）

import { useAutoAnimate } from '@formkit/auto-animate/react';
import type { UseTweetsState } from '../../hooks/useTweets';
import type { TranslationKey } from '../../i18n/translations';
import type { NgSettings, TabType } from '../../types/index';
import { Notice, NoticeButton } from '../common/Notice';
import { PostListSkeleton } from '../common/Skeleton';
import { LoadMore } from './LoadMore';
import { TweetCard } from './TweetCard';

interface PostFeedProps {
  t: (key: TranslationKey) => string;
  feed: UseTweetsState;
  /** 読み込み中の枠を出す（取りに行く順番を待っている間も含む）。 */
  isLoading: boolean;
  activeTab: TabType;
  ngSettings: NgSettings;
  openMenuId: string | null;
  onMenuToggle: (id: string | null) => void;
  onHashtagClick: (tag: string) => void;
  onAddNgUser: (handle: string) => void;
}

export const PostFeed = ({
  t, feed, isLoading, activeTab, ngSettings, openMenuId, onMenuToggle, onHashtagClick, onAddNgUser,
}: PostFeedProps) => {
  const [listRef] = useAutoAnimate<HTMLDivElement>({ duration: 500, easing: 'ease-out' });
  const posts = feed.filterTweets(feed.tweets, activeTab, ngSettings);
  const isNothingLoaded = feed.loadFailed && !isLoading && feed.tweets.length === 0;

  const failure = (retry: () => Promise<void>) => (
    <Notice actions={<NoticeButton onClick={() => void retry()}>{t('retry')}</NoticeButton>}>{t('loadFailed')}</Notice>
  );

  return (
    <>
      {isNothingLoaded && failure(() => feed.loadTweets(false))}
      {isLoading && <PostListSkeleton label={t('loading')} />}

      <div key={feed.fullRefreshKey} ref={listRef} className="flex flex-col" style={{ animation: 'tweet-list-in 0.5s ease-out' }}>
        {posts.map((post) => (
          <TweetCard
            key={post.id}
            tweet={post}
            activeTab={activeTab}
            isMenuOpen={openMenuId === post.id}
            onMenuToggle={onMenuToggle}
            onHashtagClick={onHashtagClick}
            onAddNgUser={onAddNgUser}
          />
        ))}
      </div>

      {!isLoading && !isNothingLoaded && posts.length === 0 && (
        <p className="text-center py-20 text-gray-500 text-sm">{t('noTweetsFound')}</p>
      )}
      {!isLoading && posts.length > 0 && (
        <>
          {feed.loadMoreFailed && failure(feed.loadMoreTweets)}
          <LoadMore t={t} hasMore={feed.hasMoreTweets} isLoading={feed.isLoadingMore} onClick={() => void feed.loadMoreTweets()} />
        </>
      )}
    </>
  );
};
