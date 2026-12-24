// src/hooks/useTopicPosts.ts
// ジャンルのポスト。どの画面でも同じなので、並べた画面で共通に使う

import { useCallback, useRef, useState } from 'react';
import { TOPICS } from '../constants/index';
import { fetchTopicPosts } from '../services/realtimeService';
import type { LoadedPosts, PostSource, TopicTab } from '../types/index';
import { useAutoLoad, type AutoLoad } from './useAutoLoad';

export function useTopicPosts(tab: TopicTab, auto: AutoLoad): PostSource {
  const [latest, setLatest] = useState<LoadedPosts>({ at: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const isRequesting = useRef(false);
  const loadedAt = useRef(0);

  const load = useCallback(() => {
    // 待っている間に別の画面から頼まれても、要求を重ねない
    if (isRequesting.current) return;
    isRequesting.current = true;
    setIsLoading(true);
    fetchTopicPosts(TOPICS[tab]).then((posts) => {
      isRequesting.current = false;
      setIsLoading(false);
      if (!posts) return; // 取れなかった時は、表示中のまま何も変えない
      loadedAt.current = Date.now();
      setLatest({ posts, at: loadedAt.current });
    });
  }, [tab]);

  useAutoLoad(load, loadedAt, auto);
  return { latest, isLoading, load };
}
