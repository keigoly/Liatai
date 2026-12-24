// src/types/index.ts
// 全ての型定義を一元管理

// ========== 設定関連 ==========
export type ThemeColor = string;
export type BgMode = 'default' | 'black' | 'darkblue';
export type FontSize = number;

// ========== NG設定関連 ==========
export interface NgItem {
  id: string;
  text: string;
  isRegExp: boolean;
}

export type NgUser = NgItem;
export type NgComment = NgItem;
export type NgWord = NgItem;

export interface NgSettings {
  comments: NgComment[];
  userIds: NgUser[];
}

// ========== 登録ワード・フォルダ関連 ==========
export interface RegisteredItem {
  id: string;
  text: string;
  isPinned?: boolean;
}

export interface FolderItem {
  id: string;
  name: string;
  color: string;
  /**
   * サブ色（任意）。設定するとフォルダのプレートを左右 2 色で塗る
   * （パワプロのネームプレートのメイン/サブポジションと同じ考え方）。
   * 未設定なら従来どおり単色。
   */
  subColor?: string;
  items: RegisteredItem[];
  isPinned?: boolean;
}

// ========== ツイート関連 ==========
export interface TweetHashtag {
  text: string;       // ハッシュタグのテキスト（#なし）
  indices: [number, number]; // 元テキスト中の位置 [start, end)
}

export interface Tweet {
  id: string;
  text: string;
  url: string;
  timestamp: string;
  createdAt: number;
  /** 投稿した人の名前。人気ポストのように、分からない時は空。 */
  author: string;
  handle: string;
  iconUrl: string;
  mediaUrl?: string;
  retweetCount?: string;
  likeCount?: string;
  isBest: boolean;
  /** 前はベストポストだった。時刻の順に並んでいない。 */
  wasBest?: boolean;
  replyTo?: string;
  hashtags?: TweetHashtag[]; // Yahoo JSONから取得した正確なハッシュタグ情報
}

/** Yahoo! の検索結果の一覧。 */
export interface TweetList {
  tweets: Tweet[];
  /** 続きがあるかもしれない（「もっと見る」を出す）。 */
  hasMore: boolean;
}

/** 過去のポストを見る期間（エポック秒）。どちらの端も、期間に入る。 */
export interface PostPeriod {
  since: number;
  until: number;
}

// ========== 画面（横に並べる、同じ画面の 1 つ分） ==========
export interface PaneState {
  id: string;
  view: ViewType;
  homeTab: HomeTabType;
  /** トレンドの画面で選んだタブ。まだ選んでいない時は無い。 */
  trendTab?: TrendTab;
  /** 検索中の語。検索していない時は空。 */
  keyword: string;
  /** 過去のポストを見ている時の期間。最新を見ている時は無い。 */
  period?: PostPeriod;
}

/** 開いている投稿のメニュー。全画面で 1 つだけ開く。 */
export interface OpenMenu {
  paneId: string;
  postId: string;
}

// ========== トレンド関連 ==========
/** ジャンルのタブ。 */
export type TopicTab = 'entertainment' | 'sports' | 'anime';

/** トレンドの画面のタブ。 */
export type TrendTab = 'ranking' | 'popular' | 'railway' | TopicTab;

/** ポストの一覧を出すタブ。 */
export type PostTab = 'popular' | TopicTab;

/** ジャンルのポストの集め方。 */
export interface Topic {
  /** このどれかが入っているポストを検索する。 */
  words: string[];
  /** 並べ方。hot = 話題の順、likes = いいねの多い順。 */
  order: 'hot' | 'likes';
}

/** トレンドのタブの並びの 1 つ分。この順に、左から出す。 */
export interface TrendTabItem {
  tab: TrendTab;
  isOn: boolean;
}

export type TrendState = 'up' | 'down' | 'new' | 'keep';

export interface TrendItem {
  rank: number;
  keyword: string;
  state: TrendState;
  imageUrl?: string;
  description?: string;
}

export interface TrendResult {
  updateTime: string;
  items: TrendItem[];
}

/** 取れたポストの一覧。まだ取れていない時と、読み取れなかった時は、posts が無い。 */
export interface LoadedPosts {
  posts?: Tweet[];
  /** 取れた時刻（ミリ秒）。まだなら 0。 */
  at: number;
}

/** トレンドの画面に出すポストの一覧と、その取り方。 */
export interface PostSource {
  latest: LoadedPosts;
  isLoading: boolean;
  /** いますぐ取り直す。 */
  load: () => void;
}

/** 遅れが出ている路線（地域ごと）。 */
export interface RailArea {
  area: string;
  lines: string[];
}

/** 取れた電車の遅延。まだ取れていない時と、読み取れなかった時は、areas が無い。 */
export interface LoadedRail {
  areas?: RailArea[];
  /** 取れた時刻（ミリ秒）。まだなら 0。 */
  at: number;
}

/** 取れた時刻（ミリ秒）を付けたランキング。まだなら 0。 */
export interface LoadedTrends extends TrendResult {
  at: number;
}

/** トレンドのページから取れた分。どれか 1 つだけ読めないことがあるので、取れた時刻を別々に持つ。 */
export interface LoadedPage {
  /** 1〜20 位。 */
  top: LoadedTrends;
  popular: LoadedPosts;
  rail: LoadedRail;
}

/** 表示している間だけ取りに行くための、いまの様子。 */
export interface AutoLoad {
  /** どれかの画面で表示しているか。表示していない間は取りに行かない。 */
  isActive: boolean;
  /** 自動更新の間隔（ミリ秒）。0 = しない。 */
  refreshMs: number;
}

/** トレンドのページ。1 回の取得で、3 つのタブの分が入っている。 */
export interface TrendPage extends TrendResult {
  /** 人気ポスト。読み取れなかった時は無い。 */
  popularPosts?: Tweet[];
  /** 電車の遅延。読み取れなかった時は無い（遅れが無い時とは区別する）。 */
  railDelays?: RailArea[];
}

export interface FetchTweetsResult {
  best: Tweet | null;
  timeline: Tweet[];
  /** 取得に失敗した（0 件だったのとは区別する）。 */
  failed?: boolean;
}

// ========== ポスト数グラフ関連 ==========
export type GraphPeriod = '6h' | '24h' | '7d' | '30d';

export interface TransitionEntry {
  from: number;
  to: number;
  count: number;
}

export interface TransitionResult {
  totalCount: number;
  entries: TransitionEntry[];
  positive: number;
  negative: number;
}

// ========== ビュー関連 ==========
export type TabType = 'all' | 'text' | 'media';
export type ViewType = 'home' | 'search';
export type HomeTabType = 'trends' | 'registered' | 'settings';

// ========== 最前面のウィンドウ ==========
declare global {
  interface Window {
    /** ピクチャー イン ピクチャーのウィンドウに、好きなページを出す機能（TypeScript の標準の型には、まだ無い）。 */
    readonly documentPictureInPicture?: {
      requestWindow(options?: { width?: number; height?: number; disallowReturnToOpener?: boolean }): Promise<Window>;
    };
  }
}

// ========== 認証関連 ==========
export interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

// ========== 同期関連 ==========
export interface SyncDocument<T = unknown> {
  data: T;
  updatedAt: number;
  sourceDeviceId: string;
}