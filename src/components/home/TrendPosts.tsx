// src/components/home/TrendPosts.tsx
// トレンドの画面の、ポストの一覧（人気ポストと、ジャンルごと）

import { useMemo } from 'react';
import { TOPICS } from '../../constants/index';
import type { TranslationKey } from '../../i18n/translations';
import type { PostTab, Tweet } from '../../types/index';
import { LoadFailed } from '../common/Notice';
import { PopularListSkeleton, PostListSkeleton } from '../common/Skeleton';
import { PostList } from '../search';
import type { CardHandlers } from '../search/PostItem';
import { BackToTop } from './BackToTop';

/** ジャンルの一覧に入れる語を、案内に書く数。残りは「など」にする。 */
const NAMED_WORDS = 4;

interface TrendPostsProps extends CardHandlers {
  t: (key: TranslationKey) => string;
  tab: PostTab;
  /** 取れていない間と、読み取れなかった時は無い。 */
  posts?: Tweet[];
  isLoading: boolean;
  /** NG 設定に合う投稿を除く。 */
  filter: (posts: Tweet[]) => Tweet[];
  openMenuId: string | null;
  onRetry: () => void;
  onBackToTop: () => void;
}

/** 何を集めた一覧かの案内。人の手で選んだ物に見えないように、語と並べ方を書く。 */
const TopicNote = ({ t, tab }: { t: TrendPostsProps['t']; tab: keyof typeof TOPICS }) => {
  const { words, order } = TOPICS[tab];
  const named = words.slice(0, NAMED_WORDS).map((word) => `「${word}」`).join('') + (words.length > NAMED_WORDS ? t('andMore') : '');
  return (
    <p className="px-4 py-2 text-xs text-gray-400 leading-relaxed border-b border-[var(--border-color)]">
      {t(order === 'hot' ? 'topicHot' : 'topicLikes').replace('{words}', named)}
    </p>
  );
};

export const TrendPosts = ({ t, tab, posts, isLoading, filter, openMenuId, onRetry, onBackToTop, ...handlers }: TrendPostsProps) => {
  const shown = useMemo(() => filter(posts ?? []), [filter, posts]);
  const ListSkeleton = tab === 'popular' ? PopularListSkeleton : PostListSkeleton;

  return (
    <div>
      {tab !== 'popular' && <TopicNote t={t} tab={tab} />}
      {!posts && (isLoading ? <ListSkeleton label={t('loading')} /> : <LoadFailed t={t} onRetry={onRetry} />)}
      {posts && shown.length === 0 && <p className="text-center py-20 text-gray-500 text-sm">{t('noTweetsFound')}</p>}
      {shown.length > 0 && (
        <>
          <PostList posts={shown} activeTab="all" openMenuId={openMenuId} {...handlers} />
          <BackToTop label={t('listToTop')} onClick={onBackToTop} />
        </>
      )}
    </div>
  );
};
