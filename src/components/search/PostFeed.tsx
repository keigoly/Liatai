// src/components/search/PostFeed.tsx
// 検索結果の一覧（読み込み中の枠・取れなかった時の案内・投稿・もっと見る）

import { useMemo } from 'react';
import type { UseTweetsState } from '../../hooks/useTweets';
import type { TranslationKey } from '../../i18n/translations';
import type { TabType, Tweet } from '../../types/index';
import { LoadFailed } from '../common/Notice';
import { PostListSkeleton } from '../common/Skeleton';
import { LoadMore } from './LoadMore';
import type { CardHandlers } from './PostItem';
import { PostList } from './PostList';

interface PostFeedProps extends CardHandlers {
  t: (key: TranslationKey) => string;
  feed: UseTweetsState;
  /** 読み込み中の枠を出す（取りに行く順番を待っている間も含む）。 */
  isLoading: boolean;
  activeTab: TabType;
  /** タブと NG 設定に合う投稿だけにする。 */
  filter: (posts: Tweet[]) => Tweet[];
  openMenuId: string | null;
}

export const PostFeed = ({ t, feed, isLoading, activeTab, filter, openMenuId, ...handlers }: PostFeedProps) => {
  const posts = useMemo(() => filter(feed.tweets), [filter, feed.tweets]);
  const isNothingLoaded = feed.loadFailed && !isLoading && feed.tweets.length === 0;

  return (
    <>
      {isNothingLoaded && <LoadFailed t={t} onRetry={() => void feed.loadTweets(false)} />}
      {isLoading && <PostListSkeleton label={t('loading')} />}

      <PostList key={feed.fullRefreshKey} t={t} posts={posts} activeTab={activeTab} openMenuId={openMenuId} {...handlers} />

      {!isLoading && !isNothingLoaded && posts.length === 0 && (
        <p className="text-center py-20 text-gray-500 text-sm">{t('noTweetsFound')}</p>
      )}
      {!isLoading && posts.length > 0 && (
        <>
          {feed.loadMoreFailed && <LoadFailed t={t} onRetry={() => void feed.loadMoreTweets()} />}
          <LoadMore t={t} hasMore={feed.hasMoreTweets} isLoading={feed.isLoadingMore} onClick={() => void feed.loadMoreTweets()} />
        </>
      )}
    </>
  );
};
