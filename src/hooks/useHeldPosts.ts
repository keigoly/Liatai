// src/hooks/useHeldPosts.ts
// 読んでいる途中で、一覧が入れ替わらないようにする

import { useState } from 'react';
import type { LoadedPosts, TrendTab } from '../types/index';

/** isReading の間は、前のままにする。そうでなくなった時と、タブを替えた時に、新しい物にする。 */
export function useHeldPosts(tab: TrendTab, latest: LoadedPosts, isReading: boolean): LoadedPosts {
  const [held, setHeld] = useState({ tab, loaded: latest });
  const isHeld = isReading && held.tab === tab && held.loaded.posts !== undefined;
  if (!isHeld && (held.tab !== tab || held.loaded !== latest)) setHeld({ tab, loaded: latest });
  return held.loaded;
}
