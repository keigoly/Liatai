// src/components/panes/Pane.tsx
// 画面 1 つ分（検索欄・タブ・トレンド・登録・設定・検索結果・SNS シェア）。
// 最初の画面も、「＋」で足した画面も同じこの部品なので、できることに違いは無い

import { useCallback, useEffect, useImperativeHandle, useRef, useState, type MouseEvent, type Ref, type UIEvent } from 'react';
import { useHeldPosts } from '../../hooks/useHeldPosts';
import type { SearchHistoryState } from '../../hooks/useSearchHistory';
import type { SettingsState } from '../../hooks/useSettings';
import { useTweetReplay } from '../../hooks/useTweetReplay';
import { useTweets } from '../../hooks/useTweets';
import type { YahooTrendsState } from '../../hooks/useYahooTrends';
import { BACK_TO_TOP, PANES } from '../../constants/index';
import type { Language, TranslationKey } from '../../i18n/translations';
import type { HomeTabType, LoadedPosts, PaneState, PostPeriod, PostSource, PostTab, TabType, TrendTab, Tweet, ViewType } from '../../types/index';
import type { PanePatch } from '../../utils/panes';
import { toClock } from '../../utils/period';
import { railSearchWord } from '../../utils/trends';
import { currentTrendTab } from '../../utils/trendTabs';
import { PostListSkeleton, RefreshStalled } from '../common';
import { Header } from '../Header';
import { RailDelayList, TrendList, TrendPosts, TrendTabs } from '../home';
import { RegisteredPanel } from '../RegisteredPanel';
import { AskToSave, JumpToLatest, PastFeed, PostFeed, PostList } from '../search';
import { TweetGraph } from '../search/TweetGraph';
import { SettingsPanel } from '../SettingsPanel';
import { SnsShare } from '../SnsShare';

/** 画面の外から頼める操作。 */
export interface PaneHandle {
  search: (keyword: string) => void;
}

/** 再生中の時刻に合わせて、過去の投稿を出す表示（使っていない時は isActive が false）。 */
interface ReplayControl {
  isActive: boolean;
  time: number;
  programStartMs: number;
  programEndMs: number;
  intervalMs: number;
  setIntervalMs: (ms: number) => void;
}

/** 全部の画面で共通のもの。 */
export interface SharedState {
  t: (key: TranslationKey) => string;
  language: Language;
  setLanguage: (language: Language) => void;
  settings: SettingsState;
  history: SearchHistoryState;
  /** トレンドの画面に出すタブ（左から順）。 */
  trendTabs: TrendTab[];
  yahooTrends: YahooTrendsState;
  trendPosts: Record<PostTab, PostSource>;
  /** いま使う、検索の自動更新の間隔（ミリ秒）。0 = しない。 */
  searchRefreshMs: number;
  addNgUser: (handle: string) => void;
  /** 他の画面に埋め込まれている。 */
  isEmbedded: boolean;
  replay: ReplayControl;
}

interface PaneProps {
  ref?: Ref<PaneHandle>;
  shared: SharedState;
  pane: PaneState;
  label: string;
  /** 出している。隠れている間も、中身とスクロール位置は残す。 */
  isVisible: boolean;
  /** 取得をしてよい。隠れている間と、開いてから枠に入ると分かるまでは止める。 */
  isActive: boolean;
  /** いま並んでいる画面の数。 */
  paneCount: number;
  /** 前回から残っていた検索を取りに行くまでの時間（全画面が同時に取りに行かないように、ずらす）。 */
  loadDelayMs: number;
  /** この画面で開いている投稿のメニュー。 */
  openMenuId: string | null;
  onMenuToggle: (id: string | null) => void;
  onChange: (patch: PanePatch) => void;
  /** この画面を閉じる。1 つしか無い時は渡さない。 */
  onClose?: () => void;
}

const NO_POSTS: LoadedPosts = { at: 0 };

export const Pane = ({
  ref, shared, pane, label, isVisible, isActive, paneCount, loadDelayMs, openMenuId, onMenuToggle, onChange, onClose,
}: PaneProps) => {
  const { t, language, settings, history, trendTabs, yahooTrends, trendPosts, searchRefreshMs, addNgUser, isEmbedded, replay } = shared;
  const { view, homeTab, keyword, period } = pane;

  // ========== この画面だけの状態 ==========
  const [inputValue, setInputValue] = useState(keyword);
  const [isScrolled, setIsScrolled] = useState(false);
  const [activeTab, setActiveTab] = useState<TabType>('all');
  // 開いた時に検索ワードが入っていて（前回の続きなど）、まだ取りに行っていない
  const [isRestoring, setIsRestoring] = useState(keyword !== '');
  // 過去のポストを出し直した回数。同じ語・同じ期間でもう一度探した時も、取り直す
  const [pastSeq, setPastSeq] = useState(0);
  // 前回の検索が残っていても、枠の中に出てくるまでは取りに行かない
  const [hasBeenActive, setHasBeenActive] = useState(isActive);
  if (isActive && !hasBeenActive) setHasBeenActive(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const quietUntilRef = useRef(0); // この時刻までは、一覧の中を押しても何も起こさない

  // ========== 投稿 ==========
  const tweetsState = useTweets({
    searchKeyword: keyword,
    isScrolled,
    scrollContainerRef: scrollRef,
    setIsScrolled,
    bestPostInterval: settings.bestPostInterval,
    isLogging: !isEmbedded,
    savesPosts: settings.savePosts === true,
  });
  const { tweets, loadTweets, resetTweets, filterTweets } = tweetsState;

  useEffect(() => {
    if (!isRestoring || !hasBeenActive) return;
    const timer = window.setTimeout(() => {
      setIsRestoring(false);
      if (!period) void loadTweets(false);
    }, loadDelayMs);
    return () => window.clearTimeout(timer);
  }, [isRestoring, hasBeenActive, period, loadTweets, loadDelayMs]);

  // 検索の自動更新。トレンドは useYahooTrends が別の間隔で行う。過去のポストは、増えないので更新しない
  const canRefresh = isActive && searchRefreshMs > 0 && view === 'search' && keyword !== '' && !period && !isRestoring && !replay.isActive;
  const newestId = tweets[0]?.id;
  useEffect(() => {
    if (!canRefresh) return;
    const timer = window.setInterval(() => void loadTweets(true), searchRefreshMs);
    return () => window.clearInterval(timer);
    // newestId: 新着が入るたびに数え直す（押して取り直した直後に、続けて取りに行かない）。
    // 「もっと見る」で下に足した時は数え直さない（読み込んでいる間ずっと更新が止まり、間が抜ける）
  }, [canRefresh, searchRefreshMs, loadTweets, newestId]);

  const ngFilterFn = useCallback(
    (list: Tweet[]) => filterTweets(list, activeTab, settings.ngSettings),
    [filterTweets, activeTab, settings.ngSettings],
  );
  const replayState = useTweetReplay({
    keyword,
    programStartMs: replay.programStartMs,
    programEndMs: replay.programEndMs,
    broadcastTs: replay.time,
    isSyncMode: replay.isActive,
    ngFilterFn,
  });

  // ========== トレンドの画面のタブ ==========
  const isShowingTrends = view === 'home' && homeTab === 'trends' && !replay.isActive;
  const trendTab = currentTrendTab(trendTabs, pane.trendTab);
  const postTab = trendTab === 'ranking' || trendTab === 'railway' ? undefined : trendTab;
  const postSource = postTab && trendPosts[postTab];
  // メニューを開いている間に入れ替えると、メニューごと消えて、閉じるための覆いだけが残る
  const loadedPosts = useHeldPosts(trendTab, postSource?.latest ?? NO_POSTS, isScrolled || openMenuId !== null);
  const ngOnlyFilterFn = useCallback((list: Tweet[]) => filterTweets(list, 'all', settings.ngSettings), [filterTweets, settings.ngSettings]);

  /** トレンドの画面に出す、更新した時刻。ランキングは Yahoo! が順位を出した時刻で、ほかは取れた時刻。 */
  const trendUpdateTime = () => {
    const { at } = trendTab === 'railway' ? yahooTrends.rail : loadedPosts;
    const time = trendTab === 'ranking' ? yahooTrends.updateTime : at > 0 ? toClock(new Date(at)) : '';
    return time && t('updatedAt').replace('{time}', time);
  };

  // ========== 操作 ==========
  /** 見るものを替える。一覧を空にして先頭へ戻し、検索なら取りに行く。期間を渡さなければ、最新を見る。 */
  const show = (nextView: ViewType, word: string, nextPeriod?: PostPeriod) => {
    scrollRef.current?.scrollTo({ top: 0 });
    setIsRestoring(false);
    resetTweets();
    onChange({ view: nextView, keyword: word, period: nextPeriod });
    if (nextPeriod) setPastSeq((seq) => seq + 1);
    else if (nextView === 'search') void loadTweets(false, word);
  };

  const startSearch = (word: string) => {
    history.addToHistory(word);
    show('search', word, period); // 過去のポストを見ている間は、同じ期間で語だけを替える
  };

  const searchFor = (word: string) => {
    setInputValue(word);
    startSearch(word);
  };

  /** 過去のポストを見る期間を決める。渡さなければ、最新に戻る。 */
  const showPeriod = (next?: PostPeriod) => show('search', keyword, next);

  const goHome = () => {
    setInputValue('');
    show('home', '');
    (postSource ?? yahooTrends).load();
  };

  /** ホームのタブを替える。どのタブも同じ入れ物を使うので、戻さないと、前のタブで下げた所から始まる。 */
  const changeTab = (patch: { homeTab: HomeTabType } | { trendTab: TrendTab }) => {
    scrollRef.current?.scrollTo({ top: 0 });
    onChange(patch);
  };

  /** トレンドの画面の一番下から、先頭へ戻る。「視差効果を減らす」設定では、一度で戻る。 */
  const backToTop = () => {
    const isInstant = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    quietUntilRef.current = performance.now() + BACK_TO_TOP.QUIET_MS;
    scrollRef.current?.scrollTo({ top: 0, behavior: isInstant ? 'auto' : 'smooth' });
  };

  const handleScroll = ({ currentTarget }: UIEvent<HTMLElement>) => {
    setIsScrolled(currentTarget.scrollTop > 50);
    const now = performance.now();
    if (now < quietUntilRef.current) quietUntilRef.current = Math.max(quietUntilRef.current, now + BACK_TO_TOP.QUIET_AFTER_SCROLL_MS);
  };

  /** 「上位に戻る」を続けて押して、動いて下に来た語やリンクに当たった時は、何も起こさない。 */
  const ignoreWhileReturning = (event: MouseEvent) => {
    if (performance.now() >= quietUntilRef.current) return;
    event.preventDefault();
    event.stopPropagation();
  };

  useImperativeHandle(ref, () => ({ search: searchFor }));

  // ========== 表示 ==========
  return (
    <section
      aria-label={label}
      // 隠れる時は、残った画面が広がり終わるまで見せておく。visibility だけだと、開いている小窓の中のボタンなどが、
      // それぞれの transition の分だけ遅れて消えるので、まとめて透明にする
      style={isVisible ? undefined : { visibility: 'hidden', opacity: 0, pointerEvents: 'none', transition: `0s ${PANES.SETTLE_MS}ms` }}
      className={`flex flex-col h-full border-r border-[var(--border-color)] bg-[var(--bg-color)] relative transition-colors duration-300 ${
        isEmbedded ? 'w-full max-w-[450px]' : 'min-w-0'
      }`}
    >
      <Header
        t={t}
        language={language}
        currentView={view}
        homeTab={homeTab}
        setHomeTab={(tab) => changeTab({ homeTab: tab })}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        inputValue={inputValue}
        setInputValue={setInputValue}
        onSearch={() => (inputValue.trim() ? startSearch(inputValue) : goHome())}
        onGoHome={goHome}
        trendUpdateTime={trendUpdateTime()}
        autoRefresh={settings.autoRefresh}
        setAutoRefresh={settings.setAutoRefresh}
        searchHistory={history.searchHistory}
        onRemoveHistory={history.removeFromHistory}
        onSuggestionClick={searchFor}
        onClearAllHistory={history.clearAllHistory}
        keyword={keyword}
        period={period}
        onPeriodChange={isEmbedded ? undefined : showPeriod}
        isSyncMode={replay.isActive}
        paneCount={paneCount}
        onClose={onClose}
      />

      {canRefresh && tweetsState.stalledSince > 0 && (
        <RefreshStalled t={t} since={tweetsState.stalledSince} onRetry={tweetsState.refreshNow} />
      )}

      {view === 'search' && !period && (isScrolled || tweetsState.pendingCount > 0) && (
        <div
          className={`flex justify-center z-30 pointer-events-none animate-in fade-in slide-in-from-top-4 duration-300 ${
            // ヘッダーのすぐ下に重ねる（ヘッダーに重ねると、「最前面」の切り替えなどが隠れる）
            isEmbedded ? 'absolute top-[120px] left-0 w-full' : 'relative top-2 h-0 items-start'
          }`}
        >
          <JumpToLatest t={t} count={tweetsState.pendingCount} onClick={tweetsState.mergePendingTweets} />
        </div>
      )}

      {isShowingTrends && trendTabs.length > 1 && (
        <TrendTabs t={t} tabs={trendTabs} current={trendTab} onChange={(tab) => changeTab({ trendTab: tab })} />
      )}

      {/* 「＋」で出した直後のフォーカスを受ける場所。外側に付けると、投稿を押した後に矢印キーなどで一覧が動かなくなる */}
      <div
        ref={scrollRef}
        tabIndex={-1}
        onScroll={handleScroll}
        onClickCapture={ignoreWhileReturning}
        className="flex-1 overflow-y-auto scrollbar-hide text-[1em] focus:outline-none"
      >
        {view === 'home' && !replay.isActive && (
          <div key="home-view" className="h-full flex flex-col">
            {isShowingTrends && trendTab === 'ranking' && (
              <TrendList
                t={t}
                trends={yahooTrends.items}
                updateTime={yahooTrends.updateTime}
                isLoading={yahooTrends.isLoading}
                onTrendClick={searchFor}
                onRetry={yahooTrends.load}
                onBackToTop={backToTop}
                scrollRef={scrollRef}
              />
            )}
            {isShowingTrends && postTab && postSource && (
              <TrendPosts
                key={postTab}
                t={t}
                tab={postTab}
                posts={loadedPosts.posts}
                isLoading={postSource.isLoading}
                filter={ngOnlyFilterFn}
                openMenuId={openMenuId}
                onMenuToggle={onMenuToggle}
                onHashtagClick={searchFor}
                onAddNgUser={addNgUser}
                onRetry={postSource.load}
                onBackToTop={backToTop}
              />
            )}
            {isShowingTrends && trendTab === 'railway' && (
              <RailDelayList
                t={t}
                areas={yahooTrends.rail.areas}
                isLoading={yahooTrends.isLoading}
                onLineClick={(line) => searchFor(railSearchWord(line))}
                onRetry={yahooTrends.load}
              />
            )}
            {homeTab === 'registered' && <RegisteredPanel t={t} onSearch={searchFor} />}
            {homeTab === 'settings' && (
              <SettingsPanel
                language={language}
                setLanguage={shared.setLanguage}
                t={t}
                trendTabItems={isEmbedded ? undefined : settings.trendTabItems}
                setTrendTabItems={settings.setTrendTabItems}
                trendCount={settings.trendCount}
                setTrendCount={settings.setTrendCount}
                trendRefreshInterval={settings.trendRefreshInterval}
                setTrendRefreshInterval={settings.setTrendRefreshInterval}
                searchRefreshInterval={settings.searchRefreshInterval}
                setSearchRefreshInterval={settings.setSearchRefreshInterval}
                themeColor={settings.themeColor}
                setThemeColor={settings.setThemeColor}
                bgMode={settings.bgMode}
                setBgMode={settings.setBgMode}
                fontSize={settings.fontSize}
                setFontSize={settings.setFontSize}
                ngSettings={settings.ngSettings}
                setNgSettings={settings.setNgSettings}
                graphDefaultPeriod={settings.graphDefaultPeriod}
                setGraphDefaultPeriod={settings.setGraphDefaultPeriod}
                bestPostInterval={settings.bestPostInterval}
                setBestPostInterval={settings.setBestPostInterval}
                alwaysOnTop={settings.alwaysOnTop}
                setAlwaysOnTop={settings.setAlwaysOnTop}
                savePosts={settings.savePosts}
                setSavePosts={settings.setSavePosts}
              />
            )}
          </div>
        )}

        {(view === 'search' || replay.isActive) && (
          <div key="search-view" className="animate-in fade-in duration-300">
            {/* 再生に合わせた表示の時: 準備の進み具合、または更新間隔と現在の時刻 */}
            {replay.isActive && (
              <div className="flex items-center gap-2 px-4 py-2 bg-[var(--card-bg-color)] border-b border-[var(--border-color)] text-xs text-gray-400">
                {replayState.isPreloading ? (
                  <>
                    <div className="animate-spin h-3 w-3 border-2 border-[var(--theme-color)] rounded-full border-t-transparent" />
                    <span>ツイート読み込み中...</span>
                    <span className="ml-auto">{Math.round(replayState.preloadProgress * 100)}%</span>
                  </>
                ) : (
                  <>
                    <span className="inline-block w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                    <span>REPLAY</span>
                    <div className="flex gap-1 ml-2">
                      {[1000, 3000, 5000, 10000].map((ms) => (
                        <button
                          key={ms}
                          onClick={() => replay.setIntervalMs(ms)}
                          className={`px-1.5 py-0.5 rounded text-[10px] transition-colors ${
                            replay.intervalMs === ms
                              ? 'bg-[var(--theme-color)] text-white'
                              : 'bg-[var(--bg-color)] text-gray-500 hover:text-white'
                          }`}
                        >
                          {ms / 1000}s
                        </button>
                      ))}
                    </div>
                    <span className="ml-auto">
                      {new Date(replay.time).toLocaleTimeString('ja-JP')} ({replayState.visibleTweets.length}/{replayState.bufferSize})
                    </span>
                  </>
                )}
              </div>
            )}

            {settings.savePosts === null && !isEmbedded && <AskToSave t={t} onAnswer={settings.setSavePosts} />}

            {/* ポスト数グラフ（開閉式） */}
            {keyword && !replay.isActive && (
              <TweetGraph
                key={`${settings.graphDefaultPeriod} ${keyword}`}
                t={t}
                language={language}
                keyword={hasBeenActive ? keyword : ''}
                defaultPeriod={settings.graphDefaultPeriod}
                refreshTrigger={tweetsState.bestPostUpdatedAt}
                shown={period}
                onPick={isEmbedded ? undefined : showPeriod}
              />
            )}

            {replay.isActive ? (
              <>
                {tweetsState.isTweetLoading && <PostListSkeleton label={t('loading')} />}
                <PostList
                  key={tweetsState.fullRefreshKey}
                  t={t}
                  posts={replayState.visibleTweets}
                  activeTab={activeTab}
                  openMenuId={openMenuId}
                  onMenuToggle={onMenuToggle}
                  onHashtagClick={searchFor}
                  onAddNgUser={addNgUser}
                />
                {!tweetsState.isTweetLoading && !replayState.isPreloading && replayState.visibleTweets.length === 0 && (
                  <div className="text-center py-20 text-gray-500 text-sm">この再生位置のツイートはまだありません。</div>
                )}
              </>
            ) : period ? (
              <PastFeed
                key={[keyword, period.since, period.until, pastSeq].join()}
                t={t}
                language={language}
                keyword={keyword}
                period={period}
                isReady={isActive && !isRestoring}
                savesPosts={settings.savePosts === true}
                activeTab={activeTab}
                filter={ngFilterFn}
                openMenuId={openMenuId}
                isScrolled={isScrolled}
                scrollRef={scrollRef}
                onMenuToggle={onMenuToggle}
                onHashtagClick={searchFor}
                onAddNgUser={addNgUser}
              />
            ) : (
              <PostFeed
                t={t}
                feed={tweetsState}
                isLoading={isRestoring || tweetsState.isTweetLoading}
                activeTab={activeTab}
                filter={ngFilterFn}
                openMenuId={openMenuId}
                onMenuToggle={onMenuToggle}
                onHashtagClick={searchFor}
                onAddNgUser={addNgUser}
              />
            )}
          </div>
        )}
      </div>

      {/* ホーム画面の固定フッター: SNSシェア */}
      {view === 'home' && (
        <div className="flex-shrink-0 border-t border-[var(--border-color)] bg-[var(--bg-color)]">
          <SnsShare t={t} compact />
        </div>
      )}
    </section>
  );
};
