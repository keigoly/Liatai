// src/components/panes/Pane.tsx
// 画面 1 つ分（検索欄・タブ・トレンド・登録・設定・検索結果・SNS シェア）。
// 最初の画面も、「＋」で足した画面も同じこの部品なので、できることに違いは無い

import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import type { SearchHistoryState } from '../../hooks/useSearchHistory';
import type { SettingsState } from '../../hooks/useSettings';
import { useSourceFeed } from '../../hooks/useSourceFeed';
import { useTweetReplay } from '../../hooks/useTweetReplay';
import { useTweets } from '../../hooks/useTweets';
import type { XAccess } from '../../hooks/useXAccess';
import { useXFeed } from '../../hooks/useXFeed';
import type { XTrendsState } from '../../hooks/useXTrends';
import type { YahooTrendsState } from '../../hooks/useYahooTrends';
import { PANES } from '../../constants/index';
import type { Language, TranslationKey } from '../../i18n/translations';
import type { HomeTabType, PaneState, SourceMode, TabType, TrendSource, Tweet } from '../../types/index';
import { sourceOf, type PanePatch } from '../../utils/panes';
import { formatClock, trendToKeyword } from '../../utils/xApi';
import { PostListSkeleton, SearchSourceTabs, TrendSourceTabs } from '../common';
import { Header } from '../Header';
import { TrendList } from '../home/TrendList';
import { XTrendList } from '../home/XTrendList';
import { RegisteredPanel } from '../RegisteredPanel';
import { JumpToLatest, PostFeed, TweetCard } from '../search';
import { TweetGraph } from '../search/TweetGraph';
import { SettingsPanel } from '../SettingsPanel';
import { SnsShare } from '../SnsShare';

/** 画面の外から頼める操作。 */
export interface PaneHandle {
  search: (keyword: string) => void;
}

/** 再生中の時刻に合わせて、過去の投稿を出す表示（使っていない時は isActive が false）。 */
export interface ReplayControl {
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
  yahooTrends: YahooTrendsState;
  xTrends: XTrendsState;
  xAccess: XAccess;
  /** 設定で選んだ X の自動更新の間隔。 */
  xRefreshInterval: number;
  setXRefreshInterval: (ms: number) => void;
  /** いま使う自動更新の間隔（ミリ秒）。0 = しない。 */
  yahooRefreshMs: number;
  xRefreshMs: number;
  addNgUser: (handle: string) => void;
  /** 他の画面に埋め込まれている。取得元は選べず、Yahoo! だけを使う。 */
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

export const Pane = ({
  ref, shared, pane, label, isVisible, isActive, paneCount, loadDelayMs, openMenuId, onMenuToggle, onChange, onClose,
}: PaneProps) => {
  const { t, language, settings, history, yahooTrends, xTrends, xAccess, xRefreshInterval, yahooRefreshMs, addNgUser, isEmbedded, replay } = shared;
  const { view, homeTab, keyword, trendSource } = pane;
  const source = sourceOf(pane);

  // ========== この画面だけの状態 ==========
  const [inputValue, setInputValue] = useState(keyword);
  const [isScrolled, setIsScrolled] = useState(false);
  const [activeTab, setActiveTab] = useState<TabType>('all');
  // X の案内から設定を開いた回数。1 以上なら「X の API」を開いた状態で出す
  const [xSettingsRequest, setXSettingsRequest] = useState(0);
  // 開いた時に検索ワードが入っていて（前回の続きなど）、まだ取りに行っていない。X は useXFeed が自分で取る
  const [isRestoring, setIsRestoring] = useState(keyword !== '' && source !== 'x');
  // 前回の検索が残っていても、枠の中に出てくるまでは取りに行かない（X は useXFeed が同じように待つ）
  const [hasBeenActive, setHasBeenActive] = useState(isActive);
  if (isActive && !hasBeenActive) setHasBeenActive(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [replayListRef] = useAutoAnimate<HTMLDivElement>({ duration: 500, easing: 'ease-out' });

  // ========== 投稿 ==========
  const tweetsState = useTweets({
    searchKeyword: keyword,
    isScrolled,
    scrollContainerRef: scrollRef,
    setIsScrolled,
    bestPostInterval: settings.bestPostInterval,
  });
  const { tweets, loadTweets, resetTweets, filterTweets } = tweetsState;
  const yahoo = isRestoring ? { ...tweetsState, isTweetLoading: true } : tweetsState;
  const xFeed = useXFeed({
    keyword: view === 'search' && source !== 'yahoo' ? keyword : '',
    access: xAccess,
    isActive,
    refreshMs: shared.xRefreshMs,
    isScrolled,
  });
  const feed = useSourceFeed({ source, yahoo, x: xFeed, scrollRef, setIsScrolled });

  useEffect(() => {
    if (!isRestoring || !hasBeenActive) return;
    const timer = window.setTimeout(() => {
      setIsRestoring(false);
      void loadTweets(false);
    }, loadDelayMs);
    return () => window.clearTimeout(timer);
  }, [isRestoring, hasBeenActive, loadTweets, loadDelayMs]);

  // 自動更新（Yahoo!）。X は useXFeed、トレンドは useYahooTrends / useXTrends が別の間隔で行う
  const canRefresh = isActive && yahooRefreshMs > 0 && view === 'search' && keyword !== '' && source !== 'x' && !isRestoring && !replay.isActive;
  useEffect(() => {
    if (!canRefresh) return;
    const timer = window.setInterval(() => void loadTweets(true), yahooRefreshMs);
    return () => window.clearInterval(timer);
    // tweets: 一覧が変わるたびに数え直す（押して取り直した直後に、続けて取りに行かない）
  }, [canRefresh, yahooRefreshMs, loadTweets, tweets]);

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

  // ========== 操作 ==========
  const scrollToTop = () => scrollRef.current?.scrollTo({ top: 0 });

  /** 検索を始める。once を渡すと、この検索だけ取得元を変える。 */
  const startSearch = (word: string, once: SourceMode | null = null) => {
    const nextSource = once ?? pane.searchSource;
    const isSameSearch = view === 'search' && word === keyword;
    scrollToTop();
    history.addToHistory(word);
    setIsRestoring(false);
    resetTweets();
    onChange({ view: 'search', keyword: word, onceSource: once });
    if (nextSource !== 'x') void loadTweets(false, word);
    // X は語が変わった時に自動で取り直す。同じ語なら、費用をかけないように新着だけを取る
    if (nextSource !== 'yahoo' && isSameSearch) void xFeed.refresh();
  };

  const searchFor = (word: string, once: SourceMode | null = null) => {
    setInputValue(word);
    startSearch(word, once);
  };

  const goHome = () => {
    scrollToTop();
    setInputValue('');
    setIsRestoring(false);
    resetTweets();
    onChange({ view: 'home', keyword: '', onceSource: null });
    if (trendSource === 'yahoo') yahooTrends.load();
  };

  const changeHomeTab = (tab: HomeTabType) => {
    setXSettingsRequest(0);
    onChange({ homeTab: tab });
  };

  const changeTrendSource = (next: TrendSource) => {
    scrollToTop();
    onChange({ trendSource: next });
    if (next === 'yahoo') yahooTrends.load();
  };

  const changeSearchSource = (next: SourceMode) => {
    scrollToTop();
    onChange({ searchSource: next, onceSource: null });
    // X だけを見ている間は Yahoo! を取っていないので、戻した時に追いつく
    if (source === 'x' && next !== 'x') void loadTweets(tweets.length > 0);
  };

  const openXSettings = () => {
    setXSettingsRequest((n) => n + 1);
    onChange({ view: 'home', homeTab: 'settings' });
  };

  useImperativeHandle(ref, () => ({ search: searchFor }));

  // ========== 表示 ==========
  const xTrendTime = !xAccess.missing && xTrends.updatedAt ? t('updatedAt').replace('{time}', formatClock(xTrends.updatedAt)) : '';
  const sourceTabs =
    view === 'search' ? (
      <SearchSourceTabs t={t} value={source} onChange={changeSearchSource} />
    ) : homeTab === 'trends' ? (
      <TrendSourceTabs t={t} value={trendSource} onChange={changeTrendSource} />
    ) : null;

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
        currentView={view}
        homeTab={homeTab}
        setHomeTab={changeHomeTab}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        inputValue={inputValue}
        setInputValue={setInputValue}
        onSearch={() => (inputValue.trim() ? startSearch(inputValue) : goHome())}
        onGoHome={goHome}
        trendUpdateTime={trendSource === 'x' ? xTrendTime : yahooTrends.updateTime}
        sourceTabs={isEmbedded ? null : sourceTabs}
        searchSource={source}
        autoRefresh={settings.autoRefresh}
        setAutoRefresh={settings.setAutoRefresh}
        searchHistory={history.searchHistory}
        onRemoveHistory={history.removeFromHistory}
        onSuggestionClick={searchFor}
        onClearAllHistory={history.clearAllHistory}
        isSyncMode={replay.isActive}
        paneCount={paneCount}
        onClose={onClose}
      />

      {view === 'search' && (isScrolled || feed.pendingCount > 0) && (
        <div
          className={`flex justify-center z-30 pointer-events-none animate-in fade-in slide-in-from-top-4 duration-300 ${
            // ヘッダーのすぐ下に重ねる（ヘッダーに重ねると、取得元のタブが隠れる）
            isEmbedded ? 'absolute top-[120px] left-0 w-full' : 'relative top-2 h-0 items-start'
          }`}
        >
          <JumpToLatest t={t} count={feed.pendingCount} onClick={feed.showLatest} />
        </div>
      )}

      {/* 「＋」で出した直後のフォーカスを受ける場所。外側に付けると、投稿を押した後に矢印キーなどで一覧が動かなくなる */}
      <div
        ref={scrollRef}
        tabIndex={-1}
        onScroll={(e) => setIsScrolled(e.currentTarget.scrollTop > 50)}
        className="flex-1 overflow-y-auto scrollbar-hide text-[1em] focus:outline-none"
      >
        {view === 'home' && !replay.isActive && (
          <div key="home-view" className="h-full flex flex-col">
            {homeTab === 'trends' && trendSource === 'yahoo' && (
              <TrendList
                key={yahooTrends.updateTime}
                t={t}
                trends={yahooTrends.items}
                isLoading={yahooTrends.isLoading}
                onTrendClick={searchFor}
                onRetry={yahooTrends.load}
              />
            )}
            {homeTab === 'trends' && trendSource === 'x' && (
              <XTrendList
                t={t}
                language={language}
                trends={xTrends}
                access={xAccess}
                onTrendClick={(name) => searchFor(trendToKeyword(name), 'x')}
                onOpenSettings={openXSettings}
              />
            )}
            {homeTab === 'registered' && <RegisteredPanel t={t} onSearch={searchFor} />}
            {homeTab === 'settings' && (
              <SettingsPanel
                key={xSettingsRequest}
                language={language}
                setLanguage={shared.setLanguage}
                t={t}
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
                xAccess={xAccess}
                xRefreshInterval={xRefreshInterval}
                setXRefreshInterval={shared.setXRefreshInterval}
                startsAtX={xSettingsRequest > 0}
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

            {/* ポスト数グラフ（開閉式）。Yahoo! の集計なので、X だけの時は出さない */}
            {keyword && !replay.isActive && source !== 'x' && (
              <TweetGraph keyword={hasBeenActive ? keyword : ''} defaultPeriod={settings.graphDefaultPeriod} refreshTrigger={tweetsState.bestPostUpdatedAt} />
            )}

            {replay.isActive ? (
              <>
                {tweetsState.isTweetLoading && <PostListSkeleton label={t('loading')} />}
                <div key={tweetsState.fullRefreshKey} className="flex flex-col" style={{ animation: 'tweet-list-in 0.5s ease-out' }} ref={replayListRef}>
                  {replayState.visibleTweets.map((tweet) => (
                    <TweetCard
                      key={tweet.id}
                      tweet={tweet}
                      activeTab={activeTab}
                      isMenuOpen={openMenuId === tweet.id}
                      onMenuToggle={onMenuToggle}
                      onHashtagClick={searchFor}
                      onAddNgUser={addNgUser}
                    />
                  ))}
                </div>
                {!tweetsState.isTweetLoading && !replayState.isPreloading && replayState.visibleTweets.length === 0 && (
                  <div className="text-center py-20 text-gray-500 text-sm">この再生位置のツイートはまだありません。</div>
                )}
              </>
            ) : (
              <PostFeed
                t={t}
                language={language}
                source={source}
                keyword={keyword}
                feed={feed}
                yahoo={yahoo}
                x={xFeed}
                xAccess={xAccess}
                activeTab={activeTab}
                ngSettings={settings.ngSettings}
                openMenuId={openMenuId}
                onMenuToggle={onMenuToggle}
                onHashtagClick={searchFor}
                onAddNgUser={addNgUser}
                onOpenXSettings={openXSettings}
              />
            )}
          </div>
        )}
      </div>

      {/* ホーム画面の固定フッター: SNSシェア */}
      {view === 'home' && (
        <div className="flex-shrink-0 border-t border-[var(--border-color)] bg-[var(--bg-color)]">
          <SnsShare compact />
        </div>
      )}
    </section>
  );
};
