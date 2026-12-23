// src/hooks/useXFeed.ts
// X の公式 API で検索した投稿の一覧（最初の取得・新着・もっと見る・自動更新）。
// 取った件数ぶん費用がかかるので、新着は「前回より新しい分だけ」を取りに行く。

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DEFAULTS } from '../constants/index';
import { searchX } from '../services/xService';
import type { XFailure, XFeed } from '../types/index';
import { appendOlderX, mergePendingX, receiveNewX, startXFeed } from '../utils/mergeFeeds';
import { canAutoRefreshX, usableSinceId } from '../utils/xApi';
import type { XAccess } from './useXAccess';

export interface XFeedState {
  feed: XFeed;
  /** いまの検索の最初の応答を待っている。 */
  isLoading: boolean;
  isLoadingMore: boolean;
  /** 取れなかった理由。一覧が残っている時は、その後の更新で起きた失敗。 */
  failure: XFailure | null;
  /** 「もっと見る」が取れなかった理由。 */
  moreFailure: XFailure | null;
  /** 一覧を最初から作り直すたびに変わる値。 */
  listKey: string;
  /** 新着を取る。まだ 1 件も無ければ、最初から取り直す。 */
  refresh: () => Promise<void>;
  loadMore: () => Promise<void>;
  /** 溜めてあった新着を一覧に出す。 */
  showPending: () => void;
}

interface UseXFeedProps {
  /** 検索ワード。X を使わない時は空にする。 */
  keyword: string;
  access: XAccess;
  /** 画面が出ている。隠れている間は、費用のかかる取得を始めない（始めてあった分の応答は受け取る）。 */
  isActive: boolean;
  /** 自動更新の間隔（ミリ秒）。0 = しない。 */
  refreshMs: number;
  isScrolled: boolean;
}

interface Loaded {
  /** どの検索の結果か。いまの検索と違えば、まだ応答を待っている。 */
  key: string;
  feed: XFeed;
  failure: XFailure | null;
  moreFailure: XFailure | null;
}

const NOTHING: Loaded = { key: '', feed: startXFeed([], false), failure: null, moreFailure: null };

export function useXFeed({ keyword, access, isActive, refreshMs, isScrolled }: UseXFeedProps): XFeedState {
  const { token, isChecking } = access;
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded>(NOTHING);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const key = keyword && token ? `${attempt}:${keyword}` : '';
  // 検索が変わるたびに、画面が出ていれば取得を始めてよいことにする。隠れている間に変わった時（鍵の入れ直しなど）は、次に出てくるまで待つ
  const [search, setSearch] = useState<{ key: string; token: string | null; isAllowed: boolean }>({ key: '', token: null, isAllowed: false });
  if (search.key !== key || search.token !== token || (isActive && !search.isAllowed)) setSearch({ key, token, isAllowed: isActive });
  const { isAllowed } = search;

  const isWaiting = key !== '' && loaded.key !== key;
  const current = isWaiting || key === '' ? NOTHING : loaded;

  useEffect(() => {
    if (!key || !token || !isAllowed) return;
    let alive = true;
    searchX(token, keyword).then((result) => {
      if (!alive) return;
      setLoaded(
        result.ok
          ? { ...NOTHING, key, feed: startXFeed(result.value.posts, result.value.hasMore) }
          : { ...NOTHING, key, failure: result.failure },
      );
    });
    return () => {
      // 語や取得元を変えたら捨てる。遅れて届いた応答も混ぜない
      alive = false;
      setLoaded(NOTHING);
    };
  }, [key, keyword, token, isAllowed]);

  // 下の関数とタイマーから、いつも最新の状態を見るための控え
  const latest = useRef({ key, isWaiting, current, isScrolled });
  useLayoutEffect(() => {
    latest.current = { key, isWaiting, current, isScrolled };
  });

  const isUpdating = useRef(false);
  const update = useCallback(async () => {
    const started = latest.current;
    if (!token || !started.key || started.isWaiting || isUpdating.current) return;
    const { posts, pending } = started.current.feed;
    const sinceId = usableSinceId((pending[0] ?? posts[0])?.id, Date.now());
    isUpdating.current = true;
    const result = await searchX(token, keyword, { sinceId });
    isUpdating.current = false;
    setLoaded((prev) => {
      if (prev.key !== started.key) return prev;
      if (!result.ok) return { ...prev, failure: result.failure };
      const feed = receiveNewX(prev.feed, result.value.posts, {
        // 起点を付けられなかった時は、前回の一覧との間がどれだけ空いているか分からない
        hasGap: result.value.hasMore || (!sinceId && prev.feed.posts.length > 0),
        isScrolled: latest.current.isScrolled,
        max: DEFAULTS.MAX_TWEETS,
      });
      return { ...prev, feed, failure: null };
    });
  }, [token, keyword]);

  const refresh = useCallback(async () => {
    const { key: startedKey, isWaiting: isStarting, current: shown } = latest.current;
    if (!startedKey || isStarting) return;
    if (shown.feed.posts.length === 0) setAttempt((n) => n + 1);
    else await update();
  }, [update]);

  const loadMore = useCallback(async () => {
    const started = latest.current;
    const oldestId = started.current.feed.posts.at(-1)?.id;
    if (!token || !oldestId) return;
    setIsLoadingMore(true);
    const result = await searchX(token, keyword, { untilId: oldestId });
    setIsLoadingMore(false);
    setLoaded((prev) => {
      // 待っている間に一覧の終わりが変わっていたら、途中が抜けるので足さない
      if (prev.key !== started.key || prev.feed.posts.at(-1)?.id !== oldestId) return prev;
      if (!result.ok) return { ...prev, moreFailure: result.failure };
      return { ...prev, feed: appendOlderX(prev.feed, result.value.posts, result.value.hasMore), moreFailure: null };
    });
  }, [token, keyword]);

  const showPending = useCallback(
    () => setLoaded((prev) => ({ ...prev, feed: mergePendingX(prev.feed, DEFAULTS.MAX_TWEETS) })),
    [],
  );

  const canRefresh = isActive && key !== '' && refreshMs > 0;
  useEffect(() => {
    if (!canRefresh) return;
    const timer = window.setInterval(() => {
      // 画面が見えていない間と、直すまで取れないと分かっている間は、費用をかけない
      if (document.hidden || !canAutoRefreshX(latest.current.current.failure, Date.now())) return;
      void update();
    }, refreshMs);
    return () => window.clearInterval(timer);
  }, [canRefresh, refreshMs, update]);

  return {
    feed: current.feed,
    isLoading: isWaiting || (keyword !== '' && isChecking),
    isLoadingMore,
    failure: current.failure,
    moreFailure: current.moreFailure,
    listKey: `x${key}`,
    refresh,
    loadMore,
    showPending,
  };
}
