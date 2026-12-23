// src/App.tsx
// メインアプリケーションコンポーネント

import { useState, useEffect, useRef } from 'react';
import type { TrendSource } from './types/index';
import { STORAGE_KEYS } from './constants/index';

// フック
import {
  useLocalStorage, usePanes, useSettings, useSearchHistory, useTheme, useXAccess, useXTrends, useYahooTrends,
  type InitialSearch,
} from './hooks/index';
import { useLanguage } from './hooks/useLanguage';
import { PANES, REPLAY, X_INTERVAL_OPTIONS } from './constants/index';
import { isNewWindow, keepSearchInUrl } from './utils/newWindow';
import { isSourceMode, sourceOf } from './utils/panes';

// NextGenTV ブリッジ
import { bridgeState, setBridgeOnInit, setBridgeOnTimeUpdate, setBridgeOnLiveCollect, getBroadcastTimestamp } from './lib/nextgentv-bridge';
import { useLiveCollector } from './hooks/useLiveCollector';

// コンポーネント
import { PaneBoard, type PaneHandle, type SharedState } from './components/panes';
import { WelcomeScreen } from './components/WelcomeScreen';

/** URL に付いている検索（新しいウィンドウで開いた時）。 */
const readInitialSearch = (): InitialSearch | null => {
  const params = new URLSearchParams(window.location.search);
  const keyword = params.get('q');
  const source = params.get('source');
  return keyword ? { keyword, source: isSourceMode(source) ? source : null } : null;
};

function App() {
  // ========== ウェルカム画面 ==========
  const [showWelcome, setShowWelcome] = useState(() => {
    // NextGenTV iframe 埋め込み時はウェルカム画面をスキップ
    if (window.parent !== window) return false;
    return !localStorage.getItem(STORAGE_KEYS.WELCOME_COMPLETED);
  });

  // ========== カスタムフックで状態管理 ==========
  const settings = useSettings();
  const { language, setLanguage, t } = useLanguage();
  const searchHistoryState = useSearchHistory();
  const themeStyles = useTheme({
    themeColor: settings.themeColor,
    bgMode: settings.bgMode,
    fontSize: settings.fontSize,
  });

  // ========== 画面の並び ==========
  const [initialSearch] = useState(readInitialSearch);
  const leftPaneRef = useRef<PaneHandle>(null);
  // 横に引っ張って「＋」を押すと、同じ画面が並ぶ（他の画面に埋め込まれている時は 1 つだけ）
  const board = usePanes({ initialSearch, isEmbedded: bridgeState.isEmbedded });
  const activePanes = board.panes.slice(0, board.activeCount);
  // 開いている投稿のメニュー。開いたまま枠を狭めて、その画面が隠れた時は閉じる（戻した時に、勝手に開かないように）
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  if (openMenu && !activePanes.some((pane) => openMenu.startsWith(`${pane.id}:`))) setOpenMenu(null);
  // 1 つだけで見ている検索は、並びとしては保存しない。ウィンドウを最前面へ移す・戻す時に続きを出せるように、URL に残す
  const [leftPane] = board.panes;
  const keptKeyword = board.count === 1 && leftPane.view === 'search' ? leftPane.keyword : '';
  const keptSource = sourceOf(leftPane);
  useEffect(() => {
    if (isNewWindow) keepSearchInUrl(keptKeyword, keptSource);
  }, [keptKeyword, keptSource]);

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

  const xAccess = useXAccess();
  const [savedXInterval, setXRefreshInterval] = useLocalStorage<number>(STORAGE_KEYS.X_REFRESH_INTERVAL, 0);
  // 費用がかかるので、選べる間隔以外の値（手で書き換えた設定など）では自動更新しない
  const xRefreshInterval = X_INTERVAL_OPTIONS.find((ms) => ms === savedXInterval) ?? 0;
  const xRefreshMs = settings.autoRefresh ? xRefreshInterval : 0;

  // トレンドはどの画面でも同じなので、いくつ並べても取るのは 1 回だけにする
  const isShowingTrends = (source: TrendSource) =>
    !isSyncMode && activePanes.some((pane) => pane.view === 'home' && pane.homeTab === 'trends' && pane.trendSource === source);
  const yahooTrends = useYahooTrends({
    isActive: isShowingTrends('yahoo'),
    refreshMs: settings.autoRefresh ? settings.trendRefreshInterval : 0,
  });
  const xTrends = useXTrends({ isActive: isShowingTrends('x'), access: xAccess, refreshMs: xRefreshMs });

  // 検索の自動更新は画面ごとに行う。並べた数だけ Yahoo! への要求が増えるので、多い時は間隔を空ける
  const yahooSearchCount = activePanes.filter((pane) => pane.view === 'search' && sourceOf(pane) !== 'x').length;
  const yahooRefreshMs = settings.autoRefresh ? Math.max(settings.searchRefreshInterval, yahooSearchCount * PANES.REFRESH_SPACING_MS) : 0;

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
    if (initialSearch) searchHistoryState.addToHistory(initialSearch.keyword);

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
        <WelcomeScreen t={t} onComplete={() => setShowWelcome(false)} />
      </div>
    );
  }

  const shared: SharedState = {
    t, language, setLanguage, settings, history: searchHistoryState,
    yahooTrends, xTrends, xAccess, xRefreshInterval, setXRefreshInterval, yahooRefreshMs, xRefreshMs,
    addNgUser,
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
        .animate-rank-in { opacity: 0; animation: rank-in 0.4s cubic-bezier(0.34, 1.56, 0.64, 1) forwards; }
        @keyframes tweet-list-in { 0% { opacity: 0; transform: translateY(20px); } 100% { opacity: 1; transform: translateY(0); } }
      `}</style>

      {openMenu && <div className="fixed inset-0 z-40 bg-transparent" onClick={() => setOpenMenu(null)}></div>}

      <PaneBoard shared={shared} board={board} openMenu={openMenu} setOpenMenu={setOpenMenu} leftPaneRef={leftPaneRef} />
    </div>
  );
}

export default App;
