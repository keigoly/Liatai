// src/constants/index.ts
// アプリケーション全体で使用する定数を集約

import type { ThemeColor, FontSize, NgSettings, GraphPeriod, TopicTab, TrendTabItem } from '../types/index';
import type { TranslationKey } from '../i18n/translations';

// ========== テーマカラー ==========
export const THEME_COLORS: ThemeColor[] = [
    '#1d9bf0', // Blue (default)
    '#ffd400', // Yellow
    '#f91880', // Pink
    '#7856ff', // Purple
    '#ff7a00', // Orange
    '#00ba7c', // Green
];

// ========== フォントサイズ ==========
export const FONT_SIZES: FontSize[] = [13, 14, 15, 16, 18];

// ========== 更新間隔オプション ==========
export const TREND_INTERVAL_OPTIONS = [
    { label: '1分', value: 60000 },
    { label: '3分', value: 180000 },
    { label: '5分', value: 300000 },
    { label: '10分', value: 600000 },
] as const;

export const SEARCH_INTERVAL_OPTIONS = [
    { label: '1秒', value: 1000 },
    { label: '3秒', value: 3000 },
    { label: '5秒', value: 5000 },
    { label: '10秒', value: 10000 },
] as const;

// ========== ランキングの表示数 ==========
export const TREND_COUNT_OPTIONS = [100, 50, 30, 20, 10] as const;

// ========== ジャンルのタブ ==========
/**
 * このどれかが入っているポストを、いいねの多い順に出す。
 * 「芸能」「スポーツ」のような広い語にすると、関係の薄いポストが上に来るので、具体的な語を並べる。
 */
export const TOPICS: Record<TopicTab, string[]> = {
    entertainment: ['ドラマ', '映画化', '主題歌', '音楽番組', '主演', '出演決定', '情報解禁', '舞台挨拶', '紅白歌合戦'],
    sports: ['プロ野球', 'MLB', 'Jリーグ', '大相撲', '高校野球', '侍ジャパン', 'サッカー日本代表', '天皇杯', 'Bリーグ', '箱根駅伝', 'フィギュアスケート'],
    anime: ['TVアニメ', '劇場版', 'ゲーム実況', 'ポケモン', 'アニメ化', '新作アニメ', '新作ゲーム', 'ドラクエ', 'モンハン', 'スプラトゥーン', 'ゼルダ', 'マイクラ'],
};

// ========== 電車の遅延 ==========
/** 詳しい運行情報のページ。人気ポストなどと同じページの「もっと見る」の行き先 */
export const RAIL_INFO_URL = 'https://transit.yahoo.co.jp/traininfo/top';

// ========== 更新内容 ==========
/** これまでの全部の版の更新内容 */
export const RELEASES_URL = 'https://github.com/keigoly/Liatai/releases';

// ========== フォルダ ==========
/** 1 つのフォルダに入るワードの数 */
export const FOLDER_WORD_LIMIT = 100;

// ========== フォルダカラー ==========
export const FOLDER_COLORS = [
    '#1d9bf0', // Blue
    '#f91880', // Pink
    '#00ba7c', // Green
    '#ffd400', // Yellow
    '#71767b', // Gray
    '#794bc4', // Purple
    '#f97316', // Orange
    '#ef4444', // Red
    '#0ea5e9', // Sky
    '#8b5cf6', // Violet
    '#84cc16', // Lime
    '#a855f7', // Fuchsia
] as const;

// ========== ベストポスト更新間隔 ==========
export const BEST_POST_INTERVAL_OPTIONS = [
    { labelKey: 'oneMinute', value: 60000 },
    { labelKey: 'fiveMinutes', value: 300000 },
    { labelKey: 'tenMinutes', value: 600000 },
    { labelKey: 'thirtyMinutes', value: 1800000 },
] as const;

// ========== グラフデフォルト期間 ==========
export const GRAPH_PERIOD_OPTIONS: { labelKey: TranslationKey; value: GraphPeriod }[] = [
    { labelKey: 'sixHours', value: '6h' },
    { labelKey: 'twentyFourHours', value: '24h' },
    { labelKey: 'sevenDays', value: '7d' },
    { labelKey: 'thirtyDays', value: '30d' },
];

// ========== 背景モード ==========
export const BG_MODE_OPTIONS = [
    { mode: 'default' as const, label: 'デフォルト', color: '#15202b' },
    { mode: 'darkblue' as const, label: 'ダークブルー', color: '#273340' },
    { mode: 'black' as const, label: 'ブラック', color: '#000000' },
] as const;

// ========== ストレージキー ==========
export const STORAGE_KEYS = {
    LANGUAGE: 'sidestream_settings_language',
    AUTO_REFRESH: 'sidestream_settings_autoRefresh',
    TREND_TABS: 'sidestream_settings_trendTabs',
    TREND_COUNT: 'sidestream_settings_trendCount',
    TREND_INTERVAL: 'sidestream_settings_trendInterval',
    SEARCH_INTERVAL: 'sidestream_settings_searchInterval',
    THEME_COLOR: 'sidestream_settings_themeColor',
    BG_MODE: 'sidestream_settings_bgMode',
    FONT_SIZE: 'sidestream_settings_fontSize',
    NG_SETTINGS: 'sidestream_ng_settings_v5',
    SEARCH_HISTORY: 'sidestream_search_history',
    REGISTERED_WORDS: 'sidestream_registered_words',
    FOLDERS: 'sidestream_folders',
    REGISTERED_PANEL_TAB: 'sidestream_registered_panel_tab',
    GRAPH_DEFAULT_PERIOD: 'sidestream_settings_graphDefaultPeriod',
    BEST_POST_INTERVAL: 'sidestream_settings_bestPostInterval',
    // 新しいウィンドウを最前面で開くか（ディスプレイの大きさなどで変わるので、このデバイスだけに保存する）
    ALWAYS_ON_TOP: 'sidestream_settings_alwaysOnTop',
    // 表示したポストを保存するか（保存する場所がこのデバイスなので、設定もこのデバイスだけに保存する）
    SAVE_POSTS: 'sidestream_settings_savePosts',
    DEVICE_ID: 'sidestream_device_id',
    AUTH_LAST_SYNC: 'sidestream_auth_last_sync',
    WELCOME_COMPLETED: 'sidestream_welcome_completed',
    // 更新内容を、どの版まで見たか（このデバイスだけに保存する）
    SEEN_VERSION: 'sidestream_seen_version',
    // 横に並べた画面と、それぞれの検索ワード（このデバイスだけに保存する）
    PANES: 'sidestream_panes',
} as const;

// ストレージキー → Firestoreドキュメントのマッピング
export const SYNC_KEY_MAP: Record<string, { doc: string; field?: string }> = {
    [STORAGE_KEYS.LANGUAGE]: { doc: 'settings', field: 'language' },
    [STORAGE_KEYS.AUTO_REFRESH]: { doc: 'settings', field: 'autoRefresh' },
    [STORAGE_KEYS.TREND_TABS]: { doc: 'settings', field: 'trendTabs' },
    [STORAGE_KEYS.TREND_COUNT]: { doc: 'settings', field: 'trendCount' },
    [STORAGE_KEYS.TREND_INTERVAL]: { doc: 'settings', field: 'trendInterval' },
    [STORAGE_KEYS.SEARCH_INTERVAL]: { doc: 'settings', field: 'searchInterval' },
    [STORAGE_KEYS.THEME_COLOR]: { doc: 'settings', field: 'themeColor' },
    [STORAGE_KEYS.BG_MODE]: { doc: 'settings', field: 'bgMode' },
    [STORAGE_KEYS.FONT_SIZE]: { doc: 'settings', field: 'fontSize' },
    [STORAGE_KEYS.GRAPH_DEFAULT_PERIOD]: { doc: 'settings', field: 'graphDefaultPeriod' },
    [STORAGE_KEYS.BEST_POST_INTERVAL]: { doc: 'settings', field: 'bestPostInterval' },
    [STORAGE_KEYS.NG_SETTINGS]: { doc: 'ngSettings' },
    [STORAGE_KEYS.REGISTERED_WORDS]: { doc: 'registeredWords' },
    [STORAGE_KEYS.FOLDERS]: { doc: 'folders' },
    [STORAGE_KEYS.SEARCH_HISTORY]: { doc: 'searchHistory' },
};

// ========== デフォルト値 ==========

export const DEFAULTS: {
    LANGUAGE: 'ja' | 'en';
    AUTO_REFRESH: boolean;
    TREND_TABS: TrendTabItem[];
    TREND_COUNT: number;
    TREND_INTERVAL: number;
    SEARCH_INTERVAL: number;
    THEME_COLOR: string;
    BG_MODE: 'default' | 'black' | 'darkblue';
    FONT_SIZE: number;
    NG_SETTINGS: NgSettings;
    SEARCH_HISTORY: string[];
    MAX_TWEETS: number;
    MAX_HISTORY: number;
    GRAPH_DEFAULT_PERIOD: GraphPeriod;
    BEST_POST_INTERVAL: number;
    ALWAYS_ON_TOP: boolean;
    SAVE_POSTS: boolean | null;
} = {
    LANGUAGE: 'ja',
    AUTO_REFRESH: true,
    // Yahoo!リアルタイム検索のアプリと同じ順
    TREND_TABS: [
        { tab: 'ranking', isOn: true },
        { tab: 'popular', isOn: true },
        { tab: 'railway', isOn: true },
        { tab: 'entertainment', isOn: true },
        { tab: 'sports', isOn: true },
        { tab: 'anime', isOn: true },
    ],
    TREND_COUNT: 50,
    TREND_INTERVAL: 60000,
    SEARCH_INTERVAL: 5000,
    THEME_COLOR: '#1d9bf0',
    BG_MODE: 'default',
    FONT_SIZE: 15,
    NG_SETTINGS: { comments: [], userIds: [] },
    SEARCH_HISTORY: [],
    MAX_TWEETS: 50,
    MAX_HISTORY: 20,
    GRAPH_DEFAULT_PERIOD: '6h',
    BEST_POST_INTERVAL: 300000, // 5分
    ALWAYS_ON_TOP: true,
    SAVE_POSTS: null, // まだ選んでいない。最初の検索で選んでもらい、「保存する」を選ぶまでは保存しない
};

/** 「もっと見る」を 1 回押した時に足す件数。 */
export const LOAD_MORE_COUNT = 100;

// ========== 過去のポスト ==========
export const PAST = {
    DAYS: 30,                 // Yahoo! でさかのぼれる日数
    FIRST_COUNT: 50,          // 日時を決めた時に、まず出す件数
    BULK_COUNT: 1000,         // 残りをまとめて読み込む時に、1 回押すごとに足す件数の上限
    BLOCK_SIZE: 100,          // 一覧を描き直す単位
    REQUEST_SPACING_MS: 200,  // 続けて取る時に、これより詰めて頼まない
} as const;

// ========== リンクで共有 ==========
export const SHARE = {
    URL: 'https://apps.keigoly.jp/liatai/#', // 受け取るページ。この後ろに、ポストの番号を詰めた文字を付ける
    MAX_POSTS: 200,           // 1 本に入れる件数の上限（これなら、長くても Discord の 2,000 文字に収まる）
} as const;

// ========== 表示したポストの保存 ==========
export const POST_LOG = {
    FORMAT: 'riatai-posts',   // 書き出したファイルの 1 行目に入れる、形式の名前
    VERSION: 1,               // 書き出す項目の意味を変えたら上げる（前の版のファイルも、読めるようにしておく）
    MAX_POSTS: 1_000_000,     // これを超えたら、古いポストから消す
    POST_BYTES: 900,          // 1 件が使う容量の目安（2026-12-24 に、実物と同じ大きさの 10 万件で実測）
    BATCH_SIZE: 1000,         // 書き出し・読み込みで、1 回に扱う件数
} as const;

// ========== 通信 ==========
/** Yahoo!リアルタイム検索の応答を待つ上限。過ぎたら失敗として扱い、読み込み中の表示を終わらせる。 */
export const REALTIME_TIMEOUT_MS = 20000;

/** 検索の自動更新が、これより長く続けて取れない時に、知らせを出す。短い途切れは、次の更新で追いつくので出さない。 */
export const REFRESH_STALLED_MS = 15000;

/** 表示していない間はトレンドを取り直さないので、これより古くなっていたら、次に表示する時に取り直す。 */
export const TRENDS_STALE_MS = 60000;

/**
 * トレンドは、2 つの一覧をつなげて出す。片方だけ取れない時に、前に取れた分を使い続ける長さ。
 * 自動更新の間隔は最長 10 分なので、1 回の失敗では消えない長さにしてある。
 */
export const TRENDS_KEEP_MS = 15 * 60 * 1000;

// ========== トレンドの「上位に戻る」 ==========
/** 一覧の中を押しても、何も起こさない時間。続けて押すと、動いて下に来た語やリンクに当たるため。 */
export const BACK_TO_TOP = {
    QUIET_MS: 600,              // 押してから
    QUIET_AFTER_SCROLL_MS: 300, // 止まってから（着くまでの時間は、一覧の長さで変わる。人気ポストで 1.5 秒）
} as const;

// ========== 画面（横に並べる、同じ画面の 1 つ分） ==========
export const PANES = {
    MAX: 6,                   // 並べられる数の上限
    WIDTH_PX: 360,            // 1 画面の元の幅（サイドパネルの最小の幅）。これがもう 1 つ入る所まで引っ張ると「＋」が出る
    MAX_WIDTH_PX: 450,        // 1 画面の幅の上限
    MIN_ADD_PX: 280,          // 枠をそこまで広げられない時に、足した画面がこれより細くなるなら「＋」を出さない
    MIN_KEEP_PX: 250,         // 並べた画面がこれより細くなったら、右端から隠す
    MIN_LAYOUT_PX: 345,       // 中身をふつうの大きさで並べる、いちばん狭い幅。これより狭い場所には、全体を縮めて収める
    ADD_PX: 72,               // 「＋」を置くために、画面の右にいつも残す幅
    MIN_GAP_PX: 28,           // 案内の文字が入る幅。これより細い残りは、画面を広げて埋める
    EDGE_PX: 24,              // 枠を広げ切る、これだけ手前で「＋」を出す（広げられる幅の見込みが外れても、届くように）
    SETTLE_DELAY_MS: 180,     // 幅が変わらなくなってから、止まったとみなすまでの時間
    SETTLE_MS: 220,           // 画面を足した・閉じた時などに、ちょうど収まる幅へ揃える動きの長さ
    REFRESH_SPACING_MS: 1000, // 全画面を合わせた Yahoo! への自動更新が、この間隔より詰まらないようにする
    INITIAL_STAGGER_MS: 400,  // 開いた直後に全画面が同時に取りに行かないためのずらし
} as const;

// ========== 新しいウィンドウ ==========
export const NEW_WINDOW = {
    WIDTH_PX: 420,            // 1 画面で開く時の幅
    MAX_HEIGHT_PX: 1200,
    // 最前面のウィンドウは、Chrome が大きさを抑える。開く時はディスプレイの面積の 4 分の 1 まで、手で広げる時は縦横それぞれ 8 割まで
    ON_TOP_AREA_RATIO: 0.25,
    ON_TOP_SIDE_RATIO: 0.8,
    ON_TOP_FRAME_PX: 34,      // 最前面のウィンドウの上の帯。面積には、これも入る
    ON_TOP_HEIGHT_PX: 640,    // 面積が足りない時に、幅を譲ってでも残す高さ
    ON_TOP_MIN_HEIGHT_PX: 400, // 並べた画面が入りきらなくなっても残す高さ
    SWAP_MS: 300,             // 最前面のウィンドウとふつうのウィンドウを入れ替える時に、出てくる方が出きるのを待つ時間
    LEAVE_FULLSCREEN_MS: 1000, // macOS で、全画面が解け終わるのを待つ時間
} as const;

// ========== ランクカラー ==========
export const RANK_COLORS = {
    1: 'text-[#FFD700]', // Gold
    2: 'text-[#C0C0C0]', // Silver
    3: 'text-[#C49C48]', // Bronze
    default: 'text-gray-500',
} as const;

// ========== Tweet Replay (SYNC モード) ==========
export const REPLAY = {
  MAX_VISIBLE: 50,                    // リプレイ中の最大表示ツイート数
  DRIP_INTERVAL_MS: 200,             // 同一秒の複数ツイートをドリップフィードする間隔
  DRIP_THRESHOLD: 3,                  // この件数以下なら即座に全表示
  PRELOAD_BATCH_DELAY_MS: 100,       // APIコール間のディレイ（レート制限回避）
  EXPECTED_TWEETS_PER_MINUTE: 10,    // プログレス推定用（保守的な値）
  BUFFER_MARGIN_MS: 60_000,          // 番組開始1分前からバッファ取得
  TIME_UPDATE_THROTTLE_MS: 5000,     // リプレイ中のbroadcastTs更新間隔（デフォルト5秒）
  TIME_UPDATE_OPTIONS: [1000, 5000, 10000, 30000] as readonly number[], // 選択肢: 1秒/5秒/10秒/30秒
} as const;

// ========== Firebase設定 ==========
export const FIREBASE_CONFIG = {
    apiKey: 'AIzaSyAOHBjSjR8_r3BOV6JD_jbpryMaSHsj_5E',
    authDomain: 'riatai.firebaseapp.com',
    projectId: 'riatai',
    storageBucket: 'riatai.firebasestorage.app',
    messagingSenderId: '635713763868',
    appId: '1:635713763868:web:f8c858b61c615be5ebbdd9',
};

// ========== 同期設定 ==========
export const SYNC_DEBOUNCE_MS = 500;
