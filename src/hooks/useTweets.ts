// src/hooks/useTweets.ts
// ツイート取得・管理フック

import { useState, useRef, useCallback, useEffect, useEffectEvent } from 'react';
import { logPosts } from '../lib/postLog';
import { fetchRealtimeTweets, fetchMoreTweets, fetchOlderTweets, fetchTweetsAtTime } from '../services/realtimeService';
import { sortNewestFirst, isRelevantToKeyword } from '../utils/helpers';
import { appendOlder, newestOf, oldestIdOf, prependNewer, restartFrom, withoutKnown } from '../utils/tweetList';
import { DEFAULTS, LOAD_MORE_COUNT, REALTIME_TIMEOUT_MS, REFRESH_STALLED_MS } from '../constants/index';
import type { Tweet, TweetList, NgSettings } from '../types/index';

export interface UseTweetsState {
    tweets: Tweet[];
    /** スクロール中に届いた新着の件数。 */
    pendingCount: number;
    isTweetLoading: boolean;
    /** 最初の読み込みに失敗した（0 件だったのとは区別する）。取れたら false に戻る。 */
    loadFailed: boolean;
    /** 自動更新が続けて取れていない時の、最後に取れた時刻（ミリ秒）。取れていれば 0。 */
    stalledSince: number;
    isLoadingMore: boolean;
    /** 「もっと見る」の途中で取れなくなった。もう一度呼べば、続きから取る。 */
    loadMoreFailed: boolean;
    hasMoreTweets: boolean;
    bestPostUpdatedAt: number;
    fullRefreshKey: number;
    loadTweets: (isBackground?: boolean, targetKeyword?: string) => Promise<void>;
    /** 次の自動更新を待たずに、いま新着を取る。 */
    refreshNow: () => Promise<void>;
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
    const [pendingCount, setPendingCount] = useState(0);
    const [isTweetLoading, setIsTweetLoading] = useState(false);
    const [loadFailed, setLoadFailed] = useState(false);
    const [stalledSince, setStalledSince] = useState(0);
    const [isLoadingMore, setIsLoadingMore] = useState(false);
    const [loadMoreFailed, setLoadMoreFailed] = useState(false);
    const [bestPostUpdatedAt, setBestPostUpdatedAt] = useState<number>(0);
    const [fullRefreshKey, setFullRefreshKey] = useState(0);
    const lastBestPostTime = useRef<number>(0);
    const currentPage = useRef<number>(1); // 現在のページ（1 = 最初の20件）
    // 何回目の取得か。後から頼んだ分や、語を変えた後の分に、前の応答が遅れて届いても混ぜないために使う
    const loadSeq = useRef(0);
    const isWaiting = useRef(false); // 応答を待っている
    const lastLoadedAt = useRef(0);  // 最後に取れた時刻
    const failingSince = useRef(0);  // 続けて取れていない分の、最初の 1 回を頼んだ時刻。取れていれば 0
    // 一覧に残す件数。「もっと見る」で出した分だけ増やし、新着が届いても、出した分を消さない
    const keepCount = useRef(DEFAULTS.MAX_TWEETS);
    // スクロール中に溜めている新着。画面に出すのは件数だけなので、描き直しを待たずに書き換える
    // （state にすると、届いてから描き直すまでの間に「最新のポストへ」を押した時、届いた分が消える）
    const pending = useRef(NO_TWEETS);
    // 溜めている新着と一覧の間が抜けている（取り切れないほど届いた・更新が止まっていた・溜め切れなかった）
    const isPendingSplit = useRef(false);
    // 何回目の「もっと見る」か。一覧を作り直した時にも進め、前の一覧の続きが遅れて届いても混ぜない
    const moreSeq = useRef(0);
    // tweets の最新IDセットを ref で追跡（応答を受け取った時に、いまの一覧と比べる）
    const tweetIdsRef = useRef<Set<string>>(new Set());
    useEffect(() => {
        tweetIdsRef.current = new Set(tweets.map(t => t.id));
    }, [tweets]);
    // 前の応答に入っていた投稿（一覧に出さなかった分も）。次の応答にも、ほとんどが入っている。
    // 覚えておかないと、一覧から落とした分をまた新着と数えたり、応答どうしが繋がっているのに、間が抜けたと間違えたりする
    const lastIdsRef = useRef<Set<string>>(new Set());
    /** もう受け取っている。 */
    const isKnown = useCallback(({ id }: Tweet) => tweetIdsRef.current.has(id) || lastIdsRef.current.has(id) || pending.current.some(t => t.id === id), []);

    // 「保存する」を選んだ時に、もう受け取っている分も保存する（この後の分は、届くたびに保存する）
    const logReceived = useEffectEvent(() => { if (isLogging) void logPosts(searchKeyword, [...tweets, ...pending.current]); });
    useEffect(() => { if (savesPosts) logReceived(); }, [savesPosts]);

    const clearPending = useCallback(() => {
        pending.current = NO_TWEETS;
        isPendingSplit.current = false;
        setPendingCount(0);
    }, []);

    // 「もっと見る」を押す前の状態に戻す（読み込み中なら止める）。一覧を作り直す時に呼ぶ
    const resetLoadMore = useCallback(() => {
        moreSeq.current++;
        keepCount.current = DEFAULTS.MAX_TWEETS;
        setIsLoadingMore(false);
        setLoadMoreFailed(false);
    }, []);

    // 新着を一覧の上に足す。一覧との間が抜けている時は、新着だけの一覧に作り直す
    const addNewer = useCallback((newer: Tweet[], isSplit: boolean) => {
        if (isSplit) resetLoadMore();
        const max = keepCount.current;
        setList(prev => (isSplit ? restartFrom(newer, max) : prependNewer(prev, newer, max)));
        clearPending();
    }, [resetLoadMore, clearPending]);

    // スクロール中の新着を溜める。**持つのは一覧に残す件数まで**（合流時にそれ以上は
    // 捨てられる）。件数は別に数えて表示する。上限なしで溜めると、スクロールしたまま
    // 置いておく間ずっと配列が伸び、毎回の重複判定とソートも全件に走ってメモリと CPU を
    // 食い続けていた（1 秒更新で 6 分放置すると 1 万件超・ヒープ約 3 倍）。
    const queuePending = useCallback((arrived: Tweet[], isSplit: boolean) => {
        const waiting = isSplit ? NO_TWEETS : pending.current; // 間が抜けている時は、前に溜めた分とも繋がらない
        const added = withoutKnown(arrived, waiting);
        const max = keepCount.current;
        if (isSplit || added.length + waiting.length > max) isPendingSplit.current = true;
        pending.current = sortNewestFirst(newestOf([...added, ...waiting], max));
        setPendingCount(c => c + added.length);
    }, []);

    const loadTweets = useCallback(async (isBackground = false, targetKeyword?: string) => {
        const query = targetKeyword || searchKeyword;
        if (!query) return;
        // 応答が遅い時に、自動更新で重ねて頼まない（頼んだ分が積み重なり、古い応答が後から入って順番も崩れる）
        if (isBackground && isWaiting.current) return;
        const seq = ++loadSeq.current;
        isWaiting.current = true;
        if (!isBackground) setIsTweetLoading(true);
        const askedAt = Date.now();

        try {
            const { best, timeline, failed = false } = await fetchRealtimeTweets(query);
            if (seq !== loadSeq.current) return;
            // 自動更新が 1 回取れないだけなら、何も出さない（表示中の一覧はそのまま残り、次の更新で追いつく）
            if (!isBackground || !failed) setLoadFailed(failed);
            // 前は出ていたのに 0 件で返ったのも、取れていないのと同じ
            if (failed || (timeline.length === 0 && tweetIdsRef.current.size > 0)) {
                failingSince.current ||= askedAt;
                if (Date.now() - failingSince.current >= REFRESH_STALLED_MS) setStalledSince(lastLoadedAt.current);
            } else {
                lastLoadedAt.current = Date.now();
                failingSince.current = 0;
                setStalledSince(0);
            }
            const relevantTimeline = timeline.filter(t => isRelevantToKeyword(t.text, query));
            const sortedTimeline = sortNewestFirst([...relevantTimeline]);

            const now = Date.now();
            let effectiveBest = best;

            // 前に受け取った分と 1 件も重ならない = 間が抜けている。関連の薄い投稿を除く前の並びで比べる
            const isSplit = sortedTimeline.length > 0 && !timeline.some(isKnown);

            if (isBackground) {
                if (best && (now - lastBestPostTime.current < bestPostInterval)) {
                    effectiveBest = null;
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
            if (!isBackground || timeline.length > 0) {
                // ベストポストは、出す番でない間も覚えておく（まだ出していないものは、出す時に初めて届いたことにする）
                const shownBest = best && (effectiveBest || isKnown(best)) ? [best] : [];
                lastIdsRef.current = new Set([...shownBest, ...timeline].map(t => t.id));
            }

            if (isBackground) {
                // 新着だけを足す。ベストポストの更新も、リロードせず、他の新着と一緒に上から自然に流す
                if (isScrolled) {
                    queuePending(arrived, isSplit);
                } else {
                    // 自分で先頭へ戻った時は、溜めたままの分も一緒に出す（出さないと、間が抜ける）
                    const waiting = isSplit ? NO_TWEETS : pending.current;
                    const newBest = effectiveBest ? [effectiveBest] : [];
                    const newer = [...newBest, ...sortNewestFirst([...arrived, ...waiting])];
                    addNewer(newer, isSplit || isPendingSplit.current);
                }
            } else {
                // 初回ロード: key変更でコンテナ再マウント → 全ツイート同時表示 + フェードインアニメーション
                setFullRefreshKey(k => k + 1);
                resetLoadMore();
                setList({ tweets: initialList, hasMore: true });
                clearPending();
            }
        } catch (err) {
            console.error(err);
        } finally {
            if (seq === loadSeq.current) {
                isWaiting.current = false;
                if (!isBackground) setIsTweetLoading(false);
            }
        }
    }, [searchKeyword, isScrolled, bestPostInterval, isLogging, isKnown, addNewer, queuePending, resetLoadMore, clearPending]);

    const refreshNow = useCallback(() => {
        isWaiting.current = false; // 返事の来ない取得を、待たない
        return loadTweets(true);
    }, [loadTweets]);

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
        if (pending.current.length === 0 && !isScrolled) return;
        addNewer(pending.current, isPendingSplit.current);
        if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
        }
        setIsScrolled(false);
    }, [isScrolled, scrollContainerRef, setIsScrolled, addNewer]);

    const filterTweets = useCallback((
        tweetsToFilter: Tweet[],
        activeTab: 'all' | 'text' | 'media',
        ngSettings: NgSettings
    ): Tweet[] => {
        return tweetsToFilter.filter(tweet => {
            if (activeTab === 'media' && !tweet.mediaUrl) return false;
            if (activeTab === 'text' && tweet.mediaUrl) return false;

            // 人気ポストには投稿者が入っていない。空の ID が「@」だけの NG と一致して、全部消えないようにする
            const isNgUser = tweet.handle !== '' && ngSettings.userIds.some(ng => {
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
        loadSeq.current++;
        isWaiting.current = false;
        setIsTweetLoading(false);
        resetLoadMore();
        setList(EMPTY_LIST);
        clearPending();
        setLoadFailed(false);
        setStalledSince(0);
        lastLoadedAt.current = 0;
        failingSince.current = 0;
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
        pendingCount,
        isTweetLoading,
        loadFailed,
        stalledSince,
        isLoadingMore,
        loadMoreFailed,
        hasMoreTweets,
        bestPostUpdatedAt,
        fullRefreshKey,
        loadTweets,
        refreshNow,
        loadTweetsFromTime,
        loadMoreTweets,
        mergePendingTweets,
        filterTweets,
        resetTweets,
    };
}
