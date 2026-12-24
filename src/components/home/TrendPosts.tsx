// src/components/home/TrendPosts.tsx
// トレンドの画面の、ポストの一覧（人気ポストなど）

import { useMemo } from 'react';
import type { TranslationKey } from '../../i18n/translations';
import type { Tweet } from '../../types/index';
import { LoadFailed } from '../common/Notice';
import { PopularListSkeleton } from '../common/Skeleton';
import { PostList } from '../search';
import type { CardHandlers } from '../search/PostItem';
import { BackToTop } from './BackToTop';

interface TrendPostsProps extends CardHandlers {
  t: (key: TranslationKey) => string;
  /** 取れていない間と、読み取れなかった時は無い。 */
  posts?: Tweet[];
  isLoading: boolean;
  /** NG 設定に合う投稿を除く。 */
  filter: (posts: Tweet[]) => Tweet[];
  openMenuId: string | null;
  onRetry: () => void;
  onBackToTop: () => void;
}

export const TrendPosts = ({ t, posts, isLoading, filter, openMenuId, onRetry, onBackToTop, ...handlers }: TrendPostsProps) => {
  const shown = useMemo(() => filter(posts ?? []), [filter, posts]);
  if (!posts) return isLoading ? <PopularListSkeleton label={t('loading')} /> : <LoadFailed t={t} onRetry={onRetry} />;
  if (shown.length === 0) return <p className="text-center py-20 text-gray-500 text-sm">{t('noTweetsFound')}</p>;

  return (
    <div>
      <PostList posts={shown} activeTab="all" openMenuId={openMenuId} {...handlers} />
      <BackToTop label={t('listToTop')} onClick={onBackToTop} />
    </div>
  );
};
