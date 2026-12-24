// src/hooks/useHeldPosts.ts
// 読んでいる途中で、一覧が入れ替わらないようにする

import { useState } from 'react';
import type { LoadedPosts, TrendTab } from '../types/index';

/** 一覧を下げている間は、前のままにする。先頭に戻った時と、タブを替えた時に、新しい物にする。 */
export function useHeldPosts(tab: TrendTab, latest: LoadedPosts, isScrolled: boolean): LoadedPosts {
  const [held, setHeld] = useState({ tab, loaded: latest });
  const isReading = isScrolled && held.tab === tab && held.loaded.posts !== undefined;
  if (!isReading && (held.tab !== tab || held.loaded !== latest)) setHeld({ tab, loaded: latest });
  return held.loaded;
}
