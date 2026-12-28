// src/components/search/PostList.tsx
// 投稿の並び。新着は、上から自然に流れてくる。全部を一度に入れ替える時は、key を変えて作り直す

import { useEffect, useRef } from 'react';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import type { TranslationKey } from '../../i18n/translations';
import type { TabType, Tweet } from '../../types/index';
import { PostItem, type CardHandlers } from './PostItem';

interface PostListProps extends CardHandlers {
  t: (key: TranslationKey) => string;
  posts: Tweet[];
  activeTab: TabType;
  openMenuId: string | null;
}

export const PostList = ({ t, posts, activeTab, openMenuId, ...handlers }: PostListProps) => {
  const [listRef] = useAutoAnimate<HTMLDivElement>({ duration: 500, easing: 'ease-out' });
  const latestHandlers = useRef<CardHandlers>(handlers);
  useEffect(() => {
    latestHandlers.current = handlers;
  });

  return (
    <div ref={listRef} className="flex flex-col" style={{ animation: 'tweet-list-in 0.5s ease-out' }}>
      {posts.map((post) => (
        <PostItem key={post.id} t={t} post={post} activeTab={activeTab} isMenuOpen={openMenuId === post.id} handlers={latestHandlers} />
      ))}
    </div>
  );
};
