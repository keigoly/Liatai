// src/hooks/useTweets.ts
// ツイート取得・管理フック

import { useState, useRef, useCallback, useEffect, useEffectEvent } from 'react';
import { logPosts } from '../lib/postLog';
import { fetchRealtimeTweets, fetchMoreTweets, fetchOlderTweets, fetchTweetsAtTime } from '../services/realtimeService';
import { sortNewestFirst, isRelevantToKeyword } from '../utils/helpers';
import { appendOlder, newestOf, oldestIdOf, prependNewer } from '../utils/tweetList';
import { DEFAULTS, FEED_PAUSED_MS, LOAD_MORE_COUNT, REALTIME_TIMEOUT_MS } from '../constants/index';
import type { Tweet, TweetList, NgSettings } from '../types/index';

export interface UseTweetsState {
    tweets: Tweet[];
    pendingTweets: Tweet[];
    /** スクロール中に届いた新着の件数（pendingTweets は、一覧に残す件数までしか持たない）。 */
    pendingCount: number;
    isTweetLoading: boolean;
    /** 最初の読み込みに失敗した（0 件だったのとは区別する）。取れたら false に戻る。 */
    loadFailed: boolean;
    isLoadingMore: boolean;
    /** 「もっと見る」の途中で取れなくなった。もう一度呼べば、続きから取る。 */
    loadMoreFailed: boolean;
    hasMoreTweets: boolean;
    bestPostUpdatedAt: number;
    fullRefreshKey: number;
    loadTweets: (isBackground?: boolean, targetKeyword?: string) => Promise<void>;
    loadTweetsFromTime: (targetKeyword: string, timestampMs: number) => Promise<void>;
    loadMoreTweets: () => Promise<void>;
    mergePendingTweets: () => void;
    filterTweets: (tweets: Tweet[], activeTab: 'all' | 'text' | 'media', ngSettings: NgSettings) => Tweet[];
    resetTweets: () => void;
}

interface UseTweetsProps {
    searchKeyword: string;
    isScrolled: boolean;
    scrollContainerRef: React.RefObject<HTMLDivElement | null>;
    setIsScrolled: (value: boolean) => void;
    bestPostInterval: number;
    /** 表示した投稿を、このデバイスに保存する（設定で切れる）。 */
    isLogging: boolean;
    /** 設定が「保存する」になっている。 */
    savesPosts: boolean;
}

const NO_TWEETS: Tweet[] = [];
const EMPTY_LIST: TweetList = { tweets: NO_TWEETS, hasMore: true };

export function useTweets({
    searchKeyword,
    isScrolled,
    scrollContainerRef,
    setIsScrolled,
    bestPostInterval,
    isLogging,
    savesPosts,
}: UseTweetsProps): UseTweetsState {
    const [list, setList] = useState<TweetList>(EMPTY_LIST);
    const { tweets, hasMore: hasMoreTweets } = list;
    const [pendingTweets, setPendingTweets] = useState(NO_TWEETS);
    const [pendingCount, setPendingCount] = useState(0);
    const [isTweetLoading, setIsTweetLoading] = useState(false);
    const [loadFailed, setLoadFailed] = useState(false);
    const [isLoadingMore, setIsLoadingMore] = useState(false);
    const [loadMoreFailed, setLoadMoreFailed] = useState(false);
    const [bestPostUpdatedAt, setBestPostUpdatedAt] = useState<number>(0);
    const [fullRefreshKey, setFullRefreshKey] = useState(0);
    const lastBestPostTime = useRef<number>(0);
    const currentPage = useRef<number>(1); // 現在のページ（1 = 最初の20件）
    // 何回目の検索か。語を変えた後に、前の検索の応答が遅れて届いても混ぜないために使う
    const searchSeq = useRef(0);
    const lastReceivedAt = useRef(0); // 最後に投稿を受け取った時刻
    // 更新が止まっていた間（画面が隠れていた・スリープなど）の投稿を取り切れず、いまの一覧と新着が繋がらない。
    // 足すと途中が黙って抜けるので、新着だけの一覧に入れ替える
    const hasGap = useRef(false);
    // 一覧に残す件数。「もっと見る」で出した分だけ増やし、新着が届いても、出した分を消さない
    const keepCount = useRef(DEFAULTS.MAX_TWEETS);
    // 溜めている新着と一覧の間が抜けている（更新の間に取り切れないほど届いたか、溜め切れなかった）
    const isPendingSplit = useRef(false);
    // 何回目の「もっと見る」か。一覧を作り直した時にも進め、前の一覧の続きが遅れて届いても混ぜない
    const moreSeq = useRef(0);
    // tweets の最新IDセットを ref で追跡（setPendingTweets 内での stale closure 回避）
    const tweetIdsRef = useRef<Set<string>>(new Set());
    useEffect(() => {
        tweetIdsRef.current = new Set(tweets.map(t => t.id));
    }, [tweets]);
    const pendingRef = useRef<Tweet[]>([]);
    const pendingIdsRef = useRef<Set<string>>(new Set());
    useEffect(() => {
        pendingRef.current = pendingTweets;
        pendingIdsRef.current = new Set(pendingTweets.map(t => t.id));
    }, [pendingTweets]);
    // 前の応答に入っていた投稿。一覧から落とした分（返信は後ろに並ぶので、先に落ちる）も、しばらくは次の応答に入り続ける。
    // 覚えておかないと、また新着と数えてしまい、古い返信が先頭に戻ってくる・件数が増える・同じ投稿を保存し直す
    const lastIdsRef = useRef<Set<string>>(new Set());
    /** もう受け取っている。 */
    const isKnown = useCallback(({ id }: Tweet) => tweetIdsRef.current.has(id) || pendingIdsRef.current.has(id) || lastIdsRef.current.has(id), []);

    // 「保存する」を選んだ時に、もう受け取っている分も保存する（この後の分は、届くたびに保存する）
    const logReceived = useEffectEvent(() => { if (isLogging) void logPosts(searchKeyword, [...tweets, ...pendingTweets]); });
    useEffect(() => { if (savesPosts) logReceived(); }, [savesPosts]);

    const clearPending = useCallback(() => {
        setPendingTweets(NO_TWEETS); // 毎回新しい配列にすると、新着が無い更新でも描き直してしまう
        setPendingCount(0);
        isPendingSplit.current = false;
    }, []);

    // 「もっと見る」を押す前の状態に戻す（読み込み中なら止める）。一覧を作り直す時に呼ぶ
    const resetLoadMore = useCallback(() => {
        moreSeq.current++;
        keepCount.current = DEFAULTS.MAX_TWEETS;
        setIsLoadingMore(false);
        setLoadMoreFailed(false);
    }, []);

    // 新着を一覧の上に足す。間が抜ける時は、残す件数も元に戻す（長い一覧の途中が、黙って抜けたままにならないように）
    const addNewer = useCallback((newer: Tweet[], isSplit: boolean) => {
        if (isSplit) resetLoadMore();
        const max = keepCount.current;
        setList(prev => prependNewer(prev, newer, max));
        clearPending();
    }, [resetLoadMore, clearPending]);

    // スクロール中の新着を溜める。**持つのは一覧に残す件数まで**（合流時にそれ以上は
    // 捨てられる）。件数は別に数えて表示する。上限なしで溜めると、スクロールしたまま
    // 置いておく間ずっと配列が伸び、毎回の重複判定とソートも全件に走ってメモリと CPU を
    // 食い続けていた（1 秒更新で 6 分放置すると 1 万件超・ヒープ約 3 倍）。
    const queuePending = useCallback((uniqueNew: Tweet[], isSplit: boolean) => {
        if (uniqueNew.length === 0) return;
        for (const t of uniqueNew) pendingIdsRef.current.add(t.id);
        const max = keepCount.current;
        if (isSplit || pendingIdsRef.current.size > max) isPendingSplit.current = true;
        setPendingCount(c => c + uniqueNew.length);
        setPendingTweets(prevPending => {
            const pendingIds = new Set(prevPending.map(t => t.id));
            const add = uniqueNew.filter(t => !pendingIds.has(t.id));
            if (add.length === 0) return prevPending;
            return sortNewestFirst(newestOf([...add, ...prevPending], max));
        });
    }, []);

    const loadTweets = useCallback(async (isBackground = false, targetKeyword?: string) => {
        const query = targetKeyword || searchKeyword;
        if (!query) return;
        const seq = isBackground ? searchSeq.current : ++searchSeq.current;
        if (!isBackground) setIsTweetLoading(true);

        try {
            const { best, timeline, failed = false } = await fetchRealtimeTweets(query);
            if (seq !== searchSeq.current) return;
            // 自動更新の失敗は出さない（表示中の一覧はそのまま残り、次の更新で追いつく）
            if (!isBackground || !failed) setLoadFailed(failed);
            const relevantTimeline = timeline.filter(t => isRelevantToKeyword(t.text, query));
            const sortedTimeline = sortNewestFirst([...relevantTimeline]);

            const now = Date.now();
            let effectiveBest = best;

            // 前に取った分と 1 件も重ならない = 間が抜けている
            const isSplit = sortedTimeline.length > 0 && !sortedTimeline.some(isKnown);
            if (sortedTimeline.length > 0) {
                if (now - lastReceivedAt.current > FEED_PAUSED_MS && isSplit) hasGap.current = true;
                lastReceivedAt.current = now;
            }
            const isReplacing = isBackground && hasGap.current && sortedTimeline.length > 0;
            const isAppending = isBackground && !isReplacing;

            if (isBackground) {
                if (best && (now - lastBestPostTime.current < bestPostInterval)) {
                    if (isAppending) effectiveBest = null;
                } else if (best) {
                    lastBestPostTime.current = now;
                    setBestPostUpdatedAt(now); // グラフ更新トリガー
                }
            } else {
                if (best) lastBestPostTime.current = now;
            }

            const initialList = (effectiveBest ? [effectiveBest, ...sortedTimeline] : sortedTimeline).slice(0, DEFAULTS.MAX_TWEETS);
            // 初めて届いた分。自動更新では、同じ投稿が何度も届く
            const arrived = isBackground ? initialList.filter(t => !isKnown(t)) : initialList;
            if (isLogging) void logPosts(query, arrived);
            if (!isBackground || initialList.length > 0) {
                // ベストポストは、出す番でない間も覚えておく（まだ出していないものは、出す時に初めて届いたことにする）
                const shownBest = best && isKnown(best) ? [best] : [];
                lastIdsRef.current = new Set([...shownBest, ...initialList].map(t => t.id));
            }

            if (isReplacing && isScrolled) {
                // 読んでいる場所は動かさず、「最新のポストへ」を押した時に入れ替える
                setPendingTweets(initialList);
                setPendingCount(initialList.length);
            } else if (isAppending) {
                // 新着だけを足す。ベストポストの更新も、リロードせず、他の新着と一緒に上から自然に流す
                if (isScrolled) {
                    queuePending(arrived, isSplit);
                } else {
                    // 自分で先頭へ戻った時は、溜めたままの分も一緒に出す（出さないと、間が抜ける）
                    const newBest = effectiveBest ? [effectiveBest] : [];
                    const newer = [...newBest, ...sortNewestFirst([...arrived, ...pendingRef.current])];
                    addNewer(newer, isSplit || isPendingSplit.current);
                }
            } else {
                // 初回ロード: key変更でコンテナ再マウント → 全ツイート同時表示 + フェードインアニメーション
                setFullRefreshKey(k => k + 1);
                resetLoadMore();
                setList({ tweets: initialList, hasMore: true });
                clearPending();
                hasGap.current = false;
            }
        } catch (err) {
            console.error(err);
        } finally {
            if (!isBackground && seq === searchSeq.current) setIsTweetLoading(false);
        }
    }, [searchKeyword, isScrolled, bestPostInterval, isLogging, isKnown, addNewer, queuePending, resetLoadMore, clearPending]);

    // SYNC モード用: Snowflake ID で特定時刻のツイートを直接取得する
    // 放送時間帯にジャンプし、3ページ分（約60件）を連続取得して一括セットする
    const loadTweetsFromTime = useCallback(async (targetKeyword: string, timestampMs: number) => {
        setIsTweetLoading(true);
        try {
            console.log('[useTweets] loadTweetsFromTime:', targetKeyword, new Date(timestampMs).toISOString());
            const firstBatch = await fetchTweetsAtTime(targetKeyword, timestampMs);
            let allTweets = [...firstBatch];

            // 最初のバッチの最古ツイートIDから続けて2ページ追加取得
            for (let i = 0; i < 2 && allTweets.length > 0; i++) {
                const oldestId = allTweets[allTweets.length - 1].id;
                const more = await fetchMoreTweets(targetKeyword, oldestId, 0);
                if (more.length === 0) break;
                allTweets = [...allTweets, ...more];
            }

            console.log('[useTweets] loadTweetsFromTime result:', allTweets.length, 'tweets');
            resetLoadMore();
            setList({ tweets: allTweets, hasMore: allTweets.length > 0 });
            clearPending();
            currentPage.current = 1;
            setFullRefreshKey(k => k + 1);
        } catch (err) {
            console.error('[useTweets] loadTweetsFromTime failed:', err);
        } finally {
            setIsTweetLoading(false);
        }
    }, [resetLoadMore, clearPending]);

    const mergePendingTweets = useCallback(() => {
        if (pendingTweets.length === 0 && !isScrolled) return;
        if (hasGap.current && pendingTweets.length > 0) {
            hasGap.current = false;
            resetLoadMore();
            setList({ tweets: pendingTweets, hasMore: true });
            clearPending();
        } else {
            addNewer(pendingTweets, isPendingSplit.current);
        }
        if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
        }
        setIsScrolled(false);
    }, [pendingTweets, isScrolled, scrollContainerRef, setIsScrolled, addNewer, resetLoadMore, clearPending]);

    const filterTweets = useCallback((
        tweetsToFilter: Tweet[],
        activeTab: 'all' | 'text' | 'media',
        ngSettings: NgSettings
    ): Tweet[] => {
        return tweetsToFilter.filter(tweet => {
            if (activeTab === 'media' && !tweet.mediaUrl) return false;
            if (activeTab === 'text' && tweet.mediaUrl) return false;

            const isNgUser = ngSettings.userIds.some(ng => {
                if (!ng.text) return false;
                const target = ng.text.trim();
                if (ng.isRegExp) {
                    try { return new RegExp(target, 'i').test(tweet.handle); } catch { return false; }
                } else {
                    return tweet.handle.replace('@', '') === target.replace('@', '');
                }
            });
            if (isNgUser) return false;

            const isNgComment = ngSettings.comments.some(ng => {
                if (!ng.text) return false;
                if (ng.isRegExp) {
                    try { return new RegExp(ng.text, 'i').test(tweet.text); } catch { return false; }
                } else {
                    return tweet.text.includes(ng.text);
                }
            });
            if (isNgComment) return false;

            return true;
        });
    }, []);

    const resetTweets = useCallback(() => {
        searchSeq.current++;
        setIsTweetLoading(false);
        resetLoadMore();
        setList(EMPTY_LIST);
        clearPending();
        setLoadFailed(false);
        lastBestPostTime.current = 0;
        currentPage.current = 1;
    }, [resetLoadMore, clearPending]);

    // もっと見る機能（JSON APIを使用）。Yahoo! は 1 回に 10 件ずつしか返さないので、続けて取り、届いた分から出す
    const loadMoreTweets = useCallback(async () => {
        if (!searchKeyword || isLoadingMore || tweets.length === 0) return;
        const seq = ++moreSeq.current;
        const shownCount = Math.max(keepCount.current, tweets.length);
        let fromId = oldestIdOf(tweets);
        let loadedCount = 0;
        keepCount.current = Infinity; // 読み込んでいる間に新着が届いても、続きを足す所（一覧の終わり）を落とさない
        setIsLoadingMore(true);
        setLoadMoreFailed(false);

        try {
            while (loadedCount < LOAD_MORE_COUNT) {
                const older = fromId ? await fetchOlderTweets(searchKeyword, fromId, AbortSignal.timeout(REALTIME_TIMEOUT_MS)) : [];
                if (seq !== moreSeq.current) return;
                setList(prev => appendOlder(prev, older));
                if (older.length === 0) break;
                if (isLogging) void logPosts(searchKeyword, older);
                loadedCount += older.length;
                fromId = older[older.length - 1].id;
            }
        } catch (err) {
            if (seq !== moreSeq.current) return;
            console.error('Failed to load more tweets:', err);
            setLoadMoreFailed(true);
        }
        keepCount.current = shownCount + loadedCount;
        setIsLoadingMore(false);
    }, [searchKeyword, isLoadingMore, tweets, isLogging]);

    return {
        tweets,
        pendingTweets,
        pendingCount,
        isTweetLoading,
        loadFailed,
        isLoadingMore,
        loadMoreFailed,
        hasMoreTweets,
        bestPostUpdatedAt,
        fullRefreshKey,
        loadTweets,
        loadTweetsFromTime,
        loadMoreTweets,
        mergePendingTweets,
        filterTweets,
        resetTweets,
    };
}
