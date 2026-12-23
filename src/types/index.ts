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
  author: string;
  handle: string;
  iconUrl: string;
  mediaUrl?: string;
  retweetCount?: string;
  likeCount?: string;
  isBest: boolean;
  replyTo?: string;
  hashtags?: TweetHashtag[]; // Yahoo JSONから取得した正確なハッシュタグ情報
  /** X の公式 API から取った投稿だけが持つ情報。無ければ Yahoo!リアルタイム検索から取った投稿。 */
  x?: XPostDetail;
}

// ========== 出所（検索・トレンドの取得元） ==========
/** 検索結果の取得元。both は Yahoo! と X を 1 本の一覧にまとめる。 */
export type SourceMode = 'yahoo' | 'x' | 'both';
/** トレンドの取得元。 */
export type TrendSource = 'yahoo' | 'x';

// ========== X の投稿（公式 API） ==========
export interface XLink {
  /** 本文に現れる t.co の URL。リンク先もこれを使う（X の表示要件）。 */
  url: string;
  /** 画面に出す短い形（例: example.com/abc）。 */
  displayUrl: string;
}

export interface XMedia {
  type: 'photo' | 'video' | 'animated_gif';
  /** 写真の URL、または動画の静止画の URL。 */
  imageUrl: string;
  alt?: string;
}

export interface XPostDetail {
  links: XLink[];
  /** 本文中のメンション（@ なし）。 */
  mentions: string[];
  /** 本文中のハッシュタグ（# なし）。 */
  hashtags: string[];
  /** 本文中の銘柄コード（$ なし）。 */
  cashtags: string[];
  media: XMedia[];
  /** センシティブな内容の可能性がある投稿（画像は出さず X へ案内する）。 */
  sensitive: boolean;
  replyCount: number;
  repostCount: number;
  likeCount: number;
  viewCount: number;
}

/** X から取れなかった理由。画面に出す案内と、再試行できるかを決める。 */
export type XFailureKind =
  | 'unauthorized'   // 鍵が正しくない
  | 'credits'        // 残高が無い
  | 'capped'         // 上限額・月の上限に達した
  | 'forbidden'      // アプリの権限が足りない
  | 'rateLimit'      // 短時間に呼びすぎ
  | 'badRequest'     // 検索ワードが X の書き方に合わない
  | 'server'         // X 側の障害
  | 'network';       // 通信できない・時間切れ

export interface XFailure {
  kind: XFailureKind;
  /** X が返した説明（英語）。検索ワードの誤りの時だけ画面に添える。 */
  detail?: string;
  /** 再試行できる時刻（ミリ秒）。 */
  retryAt?: number;
}

/** X から取った投稿の一覧。 */
export interface XFeed {
  posts: Tweet[];
  /** スクロール中に届いた新着（「最新のポストへ」を押すまで出さない）。 */
  pending: Tweet[];
  /** 新着を出す時に、いまの一覧へ足さずに入れ替える（間に取り切れなかった投稿がある）。 */
  pendingReplaces: boolean;
  /** 「もっと見る」で続きが取れる。 */
  hasMore: boolean;
}

// ========== 画面（横に並べる、同じ画面の 1 つ分） ==========
export interface PaneState {
  id: string;
  view: ViewType;
  homeTab: HomeTabType;
  /** 検索中の語。検索していない時は空。 */
  keyword: string;
  searchSource: SourceMode;
  trendSource: TrendSource;
  /** いまの検索だけに使う取得元（X のトレンドから検索した時など）。次の検索からは searchSource に戻る。 */
  onceSource: SourceMode | null;
}

// ========== トレンド関連 ==========
export type TrendState = 'up' | 'down' | 'new' | 'keep';

export interface TrendItem {
  rank: number;
  keyword: string;
  state: TrendState;
  imageUrl?: string;
  description?: string;
  /** 直近 24 時間のポスト数（X のトレンドだけ。1,000 件未満の時は X が返さない）。 */
  postCount?: number;
}

export interface TrendResult {
  updateTime: string;
  items: TrendItem[];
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