// src/App.tsx
// メインアプリケーションコンポーネント

import { useState, useEffect, useRef } from 'react';
import { STORAGE_KEYS } from './constants/index';

// フック
import { usePanes, useSettings, useSearchHistory, useTheme, useTopicPosts, useYahooTrends } from './hooks/index';
import { useLanguage } from './hooks/useLanguage';
import { useSyncedStorage } from './hooks/useSyncedStorage';
import { PANES, REPLAY, TOPICS } from './constants/index';
import { RELEASE_NOTES, unseenNotes } from './i18n/releaseNotes';
import type { OpenMenu, PostSource, PostTab, TrendTab } from './types/index';
import { isNewWindow, keepSearchInUrl, readSearchParams } from './utils/newWindow';
import { currentTrendTab, shownTrendTabs } from './utils/trendTabs';

// NextGenTV ブリッジ
import { bridgeState, setBridgeOnInit, setBridgeOnTimeUpdate, setBridgeOnLiveCollect, getBroadcastTimestamp } from './lib/nextgentv-bridge';
import { useLiveCollector } from './hooks/useLiveCollector';

// コンポーネント
import { PaneBoard, type PaneHandle, type SharedState } from './components/panes';
import { WelcomeScreen } from './components/WelcomeScreen';
import { WhatsNew } from './components/WhatsNew';

function App() {
  // ========== ウェルカム画面 ==========
  const [showWelcome, setShowWelcome] = useState(() => {
    // NextGenTV iframe 埋め込み時はウェルカム画面をスキップ
    if (window.parent !== window) return false;
    return !localStorage.getItem(STORAGE_KEYS.WELCOME_COMPLETED);
  });

  // ========== 新しい版の更新内容 ==========
  // どの版まで見たか。閉じると、ほかのウィンドウで出している分も消える
  const [seenVersion, setSeenVersion] = useSyncedStorage<string | null>(STORAGE_KEYS.SEEN_VERSION, null);
  const newNotes = bridgeState.isEmbedded ? [] : unseenNotes(RELEASE_NOTES, seenVersion);
  const markNotesSeen = () => setSeenVersion(RELEASE_NOTES[0].version);

  // ========== カスタムフックで状態管理 ==========
  const settings = useSettings();
  const { language, setLanguage, t } = useLanguage();
  const searchHistoryState = useSearchHistory(t);
  const themeStyles = useTheme({
    themeColor: settings.themeColor,
    bgMode: settings.bgMode,
    fontSize: settings.fontSize,
  });

  // ========== 画面の並び ==========
  // URL に付いている検索（新しいウィンドウで開いた時）
  const [{ keyword: initialKeyword, period: initialPeriod }] = useState(readSearchParams);
  const leftPaneRef = useRef<PaneHandle>(null);
  // 横に引っ張って「＋」を押すと、同じ画面が並ぶ（他の画面に埋め込まれている時は 1 つだけ）
  const board = usePanes({ initialKeyword, initialPeriod, isEmbedded: bridgeState.isEmbedded });
  const activePanes = board.panes.slice(0, board.activeCount);
  // 開いている投稿のメニュー。開いたまま枠を狭めて、その画面が隠れた時は閉じる（戻した時に、勝手に開かないように）
  const [openMenu, setOpenMenu] = useState<OpenMenu | null>(null);
  if (openMenu && !activePanes.some(({ id }) => id === openMenu.paneId)) setOpenMenu(null);
  // 1 つだけで見ている検索は、並びとしては保存しない。ウィンドウを最前面へ移す・戻す時に続きを出せるように、URL に残す
  const [leftPane] = board.panes;
  const keptKeyword = board.count === 1 && leftPane.view === 'search' ? leftPane.keyword : '';
  useEffect(() => {
    if (isNewWindow) keepSearchInUrl(keptKeyword, leftPane.period);
  }, [keptKeyword, leftPane.period]);

  // ========== ローカル状態 ==========
  // SYNC モード: 録画再生時の放送時刻タイムスタンプ
  const [broadcastTs, setBroadcastTs] = useState(0);
  // SYNC モード: ツイート更新間隔（ms）— ユーザーがUIから変更可能
  const [replayIntervalMs, setReplayIntervalMs] = useState<number>(REPLAY.TIME_UPDATE_THROTTLE_MS);
  // ライブ収集: バックグラウンドでツイートをIndexedDBに蓄積（録画再生時に利用）
  const [liveCollectInfo, setLiveCollectInfo] = useState<{ keyword: string; programStartMs: number; programEndMs: number }>({
    keyword: '', programStartMs: 0, programEndMs: 0,
  });

  // ========== Refs ==========
  const replayIntervalRef = useRef<number>(REPLAY.TIME_UPDATE_THROTTLE_MS);

  // ========== 全部の画面で共有するもの ==========
  const isSyncMode = bridgeState.mode === 'video' && broadcastTs > 0;

  // トレンドはどの画面でも同じなので、いくつ並べても取るのは 1 回だけにする。取るのは、どれかの画面で見ているタブの分だけ
  const trendTabs = shownTrendTabs(bridgeState.isEmbedded ? [] : settings.trendTabItems); // 他の画面に埋め込まれている時は、ランキングだけ
  const watchedTabs = isSyncMode ? [] : activePanes
    .filter((pane) => pane.view === 'home' && pane.homeTab === 'trends')
    .map((pane) => currentTrendTab(trendTabs, pane.trendTab));
  const autoLoad = (isWatched: (tab: TrendTab) => boolean) => ({
    isActive: watchedTabs.some(isWatched),
    refreshMs: settings.autoRefresh ? settings.trendRefreshInterval : 0,
  });
  const yahooTrends = useYahooTrends(settings.trendCount, autoLoad((tab) => !(tab in TOPICS)));
  const trendPosts: Record<PostTab, PostSource> = {
    popular: { latest: yahooTrends.popular, isLoading: yahooTrends.isLoading, load: yahooTrends.load },
    entertainment: useTopicPosts('entertainment', autoLoad((tab) => tab === 'entertainment')),
    sports: useTopicPosts('sports', autoLoad((tab) => tab === 'sports')),
    anime: useTopicPosts('anime', autoLoad((tab) => tab === 'anime')),
  };

  // 検索の自動更新は画面ごとに行う。並べた数だけ Yahoo! への要求が増えるので、多い時は間隔を空ける
  const searchingCount = activePanes.filter((pane) => pane.view === 'search' && !pane.period).length;
  const searchRefreshMs = settings.autoRefresh ? Math.max(settings.searchRefreshInterval, searchingCount * PANES.REFRESH_SPACING_MS) : 0;

  const addNgUser = (handle: string) => {
    const exists = settings.ngSettings.userIds.some(u => u.text === handle);
    if (!exists) {
      settings.setNgSettings(prev => ({
        ...prev,
        userIds: [...prev.userIds, { id: crypto.randomUUID(), text: handle, isRegExp: false }],
      }));
    }
    setOpenMenu(null);
  };

  // ========== Effects ==========
  useEffect(() => {
    if (initialKeyword) searchHistoryState.addToHistory(initialKeyword);

    // NextGenTV iframe 埋め込み時: NEXTGENTV_INIT で受信したキーワードで自動検索
    if (bridgeState.isEmbedded) {
      setBridgeOnInit((keyword, mode) => {
        console.log('[リアタイ App] INIT received:', keyword, mode);
        leftPaneRef.current?.search(keyword);
      });
      // ライブ収集: LIVE_COLLECT メッセージで番組情報を受け取りバックグラウンド収集を開始
      setBridgeOnLiveCollect((keyword, programStartMs, programEndMs) => {
        console.log('[リアタイ App] LIVE_COLLECT received:', keyword);
        setLiveCollectInfo({ keyword, programStartMs, programEndMs });
      });
      // SYNC モード: TIME_UPDATE を受信するたびに放送時刻を更新
      // 一時停止中は更新を停止してツイート表示を完全に止める
      // replayIntervalRef で最新の間隔設定をクロージャ内から参照する
      let lastUpdate = 0;
      setBridgeOnTimeUpdate(() => {
        if (bridgeState.paused) return;
        const now = Date.now();
        if (now - lastUpdate < replayIntervalRef.current) return;
        lastUpdate = now;
        const ts = getBroadcastTimestamp();
        setBroadcastTs(ts);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // replayIntervalMs が変更されたら ref を同期
  useEffect(() => {
    replayIntervalRef.current = replayIntervalMs;
  }, [replayIntervalMs]);

  // ========== ライブ収集（バックグラウンド） ==========
  useLiveCollector(liveCollectInfo);

  // ========== レンダリング ==========
  // ウェルカム画面（初回起動時のみ）
  if (showWelcome) {
    return (
      <div style={themeStyles}>
        <WelcomeScreen
          t={t}
          onComplete={() => {
            setShowWelcome(false);
            markNotesSeen(); // 初めて使う人には、何が変わったかを知らせない
          }}
        />
      </div>
    );
  }

  const shared: SharedState = {
    t, language, setLanguage, settings, history: searchHistoryState,
    trendTabs, yahooTrends, trendPosts, searchRefreshMs, addNgUser,
    isEmbedded: bridgeState.isEmbedded,
    replay: {
      isActive: isSyncMode,
      time: broadcastTs,
      programStartMs: bridgeState.programStartTime ? new Date(bridgeState.programStartTime).getTime() : 0,
      programEndMs: bridgeState.programEndTime ? new Date(bridgeState.programEndTime).getTime() : 0,
      intervalMs: replayIntervalMs,
      setIntervalMs: setReplayIntervalMs,
    },
  };

  return (
    <div className="w-full h-screen bg-[var(--bg-color)] flex overflow-hidden transition-colors duration-300" style={themeStyles}>
      <style>{`
        .scrollbar-hide::-webkit-scrollbar { display: none; }
        .scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }
        @keyframes rank-in { 0% { opacity: 0; transform: translateY(-20px); } 100% { opacity: 1; transform: translateY(0); } }
        .animate-rank-in { opacity: 0; animation: rank-in 0.4s cubic-bezier(0.34, 1.56, 0.64, 1) var(--rank-delay) forwards; } /* --rank-delay が付くまで動かない（useRankIn） */
        @media (prefers-reduced-motion: reduce) { .animate-rank-in { opacity: 1; animation: none; } }
        @keyframes tweet-list-in { 0% { opacity: 0; transform: translateY(20px); } 100% { opacity: 1; transform: translateY(0); } }
      `}</style>

      {openMenu && <div className="fixed inset-0 z-40 bg-transparent" onClick={() => setOpenMenu(null)}></div>}

      <PaneBoard shared={shared} board={board} openMenu={openMenu} setOpenMenu={setOpenMenu} leftPaneRef={leftPaneRef} />

      {newNotes.length > 0 && <WhatsNew t={t} language={language} notes={newNotes} onClose={markNotesSeen} />}
    </div>
  );
}

export default App;
