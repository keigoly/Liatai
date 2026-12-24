// src/hooks/useSettings.ts
// 設定関連の状態管理フック

import { useMemo } from 'react';
import { useSyncedStorage } from './useSyncedStorage';
import { saveStorage } from '../utils/storage';
import { arrangeTrendTabs } from '../utils/trendTabs';
import { STORAGE_KEYS, DEFAULTS } from '../constants/index';
import type { ThemeColor, BgMode, FontSize, NgSettings, GraphPeriod, TrendTabItem } from '../types/index';

export interface SettingsState {
    // 自動更新
    autoRefresh: boolean;
    setAutoRefresh: React.Dispatch<React.SetStateAction<boolean>>;

    // トレンドの画面のタブ（オフの物も含む。この順に、左から出す）
    trendTabItems: TrendTabItem[];
    setTrendTabItems: (items: TrendTabItem[]) => void;

    // ランキングを何位まで出すか
    trendCount: number;
    setTrendCount: React.Dispatch<React.SetStateAction<number>>;

    // 更新間隔
    trendRefreshInterval: number;
    setTrendRefreshInterval: React.Dispatch<React.SetStateAction<number>>;
    searchRefreshInterval: number;
    setSearchRefreshInterval: React.Dispatch<React.SetStateAction<number>>;

    // テーマ
    themeColor: ThemeColor;
    setThemeColor: React.Dispatch<React.SetStateAction<ThemeColor>>;
    bgMode: BgMode;
    setBgMode: React.Dispatch<React.SetStateAction<BgMode>>;
    fontSize: FontSize;
    setFontSize: React.Dispatch<React.SetStateAction<FontSize>>;

    // NG設定
    ngSettings: NgSettings;
    setNgSettings: (settings: NgSettings | ((prev: NgSettings) => NgSettings)) => void;

    // グラフ
    graphDefaultPeriod: GraphPeriod;
    setGraphDefaultPeriod: React.Dispatch<React.SetStateAction<GraphPeriod>>;

    // ベストポスト更新間隔
    bestPostInterval: number;
    setBestPostInterval: React.Dispatch<React.SetStateAction<number>>;

    // 新しいウィンドウを最前面で開く
    alwaysOnTop: boolean;
    setAlwaysOnTop: React.Dispatch<React.SetStateAction<boolean>>;

    // 表示したポストの保存（null は、まだ選んでいない）
    savePosts: boolean | null;
    setSavePosts: (value: boolean) => void;
}

export function useSettings(): SettingsState {
    const [autoRefresh, setAutoRefresh] = useSyncedStorage<boolean>(
        STORAGE_KEYS.AUTO_REFRESH,
        DEFAULTS.AUTO_REFRESH
    );

    const [savedTrendTabs, setTrendTabItems] = useSyncedStorage<TrendTabItem[]>(
        STORAGE_KEYS.TREND_TABS,
        DEFAULTS.TREND_TABS
    );
    const trendTabItems = useMemo(() => arrangeTrendTabs(savedTrendTabs), [savedTrendTabs]);

    const [trendCount, setTrendCount] = useSyncedStorage<number>(
        STORAGE_KEYS.TREND_COUNT,
        DEFAULTS.TREND_COUNT
    );

    const [trendRefreshInterval, setTrendRefreshInterval] = useSyncedStorage<number>(
        STORAGE_KEYS.TREND_INTERVAL,
        DEFAULTS.TREND_INTERVAL
    );

    const [searchRefreshInterval, setSearchRefreshInterval] = useSyncedStorage<number>(
        STORAGE_KEYS.SEARCH_INTERVAL,
        DEFAULTS.SEARCH_INTERVAL
    );

    const [themeColor, setThemeColor] = useSyncedStorage<ThemeColor>(
        STORAGE_KEYS.THEME_COLOR,
        DEFAULTS.THEME_COLOR
    );

    const [bgMode, setBgMode] = useSyncedStorage<BgMode>(
        STORAGE_KEYS.BG_MODE,
        DEFAULTS.BG_MODE
    );

    const [fontSize, setFontSize] = useSyncedStorage<FontSize>(
        STORAGE_KEYS.FONT_SIZE,
        DEFAULTS.FONT_SIZE
    );

    const [ngSettings, setNgSettingsState] = useSyncedStorage<NgSettings>(
        STORAGE_KEYS.NG_SETTINGS,
        DEFAULTS.NG_SETTINGS
    );

    const [graphDefaultPeriod, setGraphDefaultPeriod] = useSyncedStorage<GraphPeriod>(
        STORAGE_KEYS.GRAPH_DEFAULT_PERIOD,
        DEFAULTS.GRAPH_DEFAULT_PERIOD
    );

    const [bestPostInterval, setBestPostInterval] = useSyncedStorage<number>(
        STORAGE_KEYS.BEST_POST_INTERVAL,
        DEFAULTS.BEST_POST_INTERVAL
    );

    const [alwaysOnTop, setAlwaysOnTop] = useSyncedStorage<boolean>(
        STORAGE_KEYS.ALWAYS_ON_TOP,
        DEFAULTS.ALWAYS_ON_TOP
    );

    const [savePosts, setSavePostsState] = useSyncedStorage<boolean | null>(
        STORAGE_KEYS.SAVE_POSTS,
        DEFAULTS.SAVE_POSTS
    );
    const setSavePosts = (value: boolean) => {
        saveStorage(STORAGE_KEYS.SAVE_POSTS, value); // postLog は書くたびにここを見る。選んだ時に出している分から保存できるように、先に書いておく
        setSavePostsState(value);
    };

    // NG設定用のラッパー関数
    const setNgSettings = (newSettings: NgSettings | ((prev: NgSettings) => NgSettings)) => {
        setNgSettingsState(prev => {
            return typeof newSettings === 'function' ? newSettings(prev) : newSettings;
        });
    };

    return {
        autoRefresh,
        setAutoRefresh,
        trendTabItems,
        setTrendTabItems,
        trendCount,
        setTrendCount,
        trendRefreshInterval,
        setTrendRefreshInterval,
        searchRefreshInterval,
        setSearchRefreshInterval,
        themeColor,
        setThemeColor,
        bgMode,
        setBgMode,
        fontSize,
        setFontSize,
        ngSettings,
        setNgSettings,
        graphDefaultPeriod,
        setGraphDefaultPeriod,
        bestPostInterval,
        setBestPostInterval,
        alwaysOnTop,
        setAlwaysOnTop,
        savePosts,
        setSavePosts,
    };
}
