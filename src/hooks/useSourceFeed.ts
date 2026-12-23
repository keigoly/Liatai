// src/hooks/useSourceFeed.ts
// 選んだ取得元（Yahoo! / X / 両方）の投稿を、1 本の一覧として扱えるようにまとめるフック

import { useMemo, type RefObject } from 'react';
import type { SourceMode, Tweet } from '../types/index';
import { mergeChronological } from '../utils/mergeFeeds';
import type { UseTweetsState } from './useTweets';
import type { XFeedState } from './useXFeed';

export interface SourceFeed {
  posts: Tweet[];
  /** スクロール中に届いた、まだ出していない新着の件数。 */
  pendingCount: number;
  /** まだ何も出せない（読み込み中の枠を出す）。 */
  isLoading: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  /** 一覧を最初から作り直すたびに変わる値。 */
  listKey: string;
  /** 新着を出して先頭へ戻る。 */
  showLatest: () => void;
  loadMore: () => void;
}

interface UseSourceFeedProps {
  source: SourceMode;
  yahoo: UseTweetsState;
  x: XFeedState;
  scrollRef: RefObject<HTMLDivElement | null>;
  setIsScrolled: (value: boolean) => void;
}

/** 新着の件数。両方で届いた同じ投稿は 1 件と数える。 */
const countPending = (yahoo: UseTweetsState, x: XFeedState): number => {
  const yahooIds = new Set([...yahoo.tweets, ...yahoo.pendingTweets].map((t) => t.id));
  const shownInX = new Set(x.feed.posts.map((t) => t.id));
  const alreadyShown = yahoo.pendingTweets.filter((t) => shownInX.has(t.id)).length;
  return yahoo.pendingCount - alreadyShown + x.feed.pending.filter((t) => !yahooIds.has(t.id)).length;
};

export function useSourceFeed({ source, yahoo, x, scrollRef, setIsScrolled }: UseSourceFeedProps): SourceFeed {
  const merged = useMemo(
    () => (source === 'both' ? mergeChronological(yahoo.tweets, x.feed.posts) : []),
    [source, yahoo.tweets, x.feed.posts],
  );

  const scrollToTop = () => {
    scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    setIsScrolled(false);
  };

  if (source === 'yahoo') {
    return {
      posts: yahoo.tweets,
      pendingCount: yahoo.pendingCount,
      isLoading: yahoo.isTweetLoading,
      isLoadingMore: yahoo.isLoadingMore,
      hasMore: yahoo.hasMoreTweets,
      listKey: `y${yahoo.fullRefreshKey}`,
      showLatest: yahoo.mergePendingTweets,
      loadMore: () => void yahoo.loadMoreTweets(),
    };
  }

  if (source === 'x') {
    return {
      posts: x.feed.posts,
      pendingCount: x.feed.pending.length,
      isLoading: x.isLoading,
      isLoadingMore: x.isLoadingMore,
      hasMore: x.feed.hasMore,
      listKey: x.listKey,
      showLatest: () => {
        x.showPending();
        scrollToTop();
      },
      loadMore: () => void x.loadMore(),
    };
  }

  return {
    posts: merged,
    pendingCount: countPending(yahoo, x),
    // 先に届いた方から出す
    isLoading: merged.length === 0 && (yahoo.isTweetLoading || x.isLoading),
    isLoadingMore: yahoo.isLoadingMore || x.isLoadingMore,
    hasMore: (yahoo.tweets.length > 0 && yahoo.hasMoreTweets) || x.feed.hasMore,
    listKey: `y${yahoo.fullRefreshKey}`,
    showLatest: () => {
      x.showPending();
      yahoo.mergePendingTweets();
      scrollToTop();
    },
    loadMore: () => {
      if (yahoo.hasMoreTweets) void yahoo.loadMoreTweets();
      if (x.feed.hasMore) void x.loadMore();
    },
  };
}
