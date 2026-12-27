// src/components/search/PostItem.tsx
// 一覧の中の投稿 1 件。中身が変わらなければ描き直さない

import { memo, type RefObject } from 'react';
import type { TranslationKey } from '../../i18n/translations';
import type { TabType, Tweet } from '../../types/index';
import { TweetCard } from './TweetCard';

export interface CardHandlers {
  onMenuToggle: (id: string | null) => void;
  onHashtagClick: (tag: string) => void;
  onAddNgUser: (handle: string) => void;
}

interface PostItemProps {
  t: (key: TranslationKey) => string;
  post: Tweet;
  activeTab: TabType;
  isMenuOpen: boolean;
  /** 押された時の処理。検索欄に 1 文字入れるたびに全部の投稿を描き直さないように、ref で渡す。 */
  handlers: RefObject<CardHandlers>;
}

export const PostItem = memo(({ t, post, activeTab, isMenuOpen, handlers }: PostItemProps) => (
  <TweetCard
    t={t}
    tweet={post}
    activeTab={activeTab}
    isMenuOpen={isMenuOpen}
    onMenuToggle={(id) => handlers.current.onMenuToggle(id)}
    onHashtagClick={(tag) => handlers.current.onHashtagClick(tag)}
    onAddNgUser={(handle) => handlers.current.onAddNgUser(handle)}
  />
));
