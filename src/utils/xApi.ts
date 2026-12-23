// src/utils/xApi.ts
// X の公式 API v2 への問い合わせと、応答の読み取り（純粋関数。通信は services/xService.ts）
//
// 項目の名前は、公式の定義（OpenAPI 2.175）と公式 SDK が使う新しい名前（post.fields / note_post /
// repost_count）で送る。説明ページには古い名前（note_tweet / retweet_count）も残っているので、
// 受け取る側はどちらの名前でも読めるようにしてある。

import { X_API } from '../constants/index.ts';
import { compareNewest } from './mergeFeeds.ts';
import type { TrendItem, Tweet, XFailure, XMedia, XPostDetail } from '../types/index';

type Json = Record<string, unknown>;

const asObject = (value: unknown): Json =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : {};
const asList = (value: unknown): Json[] => (Array.isArray(value) ? value.map(asObject) : []);
const asText = (value: unknown): string => (typeof value === 'string' ? value : '');
const asCount = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
const texts = (list: unknown, key: string): string[] => [
  ...new Set(asList(list).map((item) => asText(item[key])).filter(Boolean)),
];

// ========== 問い合わせ ==========

/** 検索欄の語を X の検索の書き方にそろえる（全角の空白・＃・＠ は X では区切りや記号として扱われない）。 */
export const toXQuery = (keyword: string): string =>
  keyword.replace(/＃/g, '#').replace(/＠/g, '@').replace(/\s+/g, ' ').trim();

/** トレンド名を検索語にする。空白を含む名前は、X と同じように引用符でひとまとまりにする。 */
export const trendToKeyword = (name: string): string => {
  const trimmed = name.trim();
  return /\s/.test(trimmed) && !trimmed.includes('"') ? `"${trimmed}"` : trimmed;
};

export interface XSearchRange {
  /** この ID より新しい投稿だけ（新着の取得）。 */
  sinceId?: string;
  /** この ID より古い投稿だけ（もっと見る）。 */
  untilId?: string;
}

export const buildXSearchUrl = (keyword: string, { sinceId, untilId }: XSearchRange = {}): string => {
  const params = new URLSearchParams({
    query: toXQuery(keyword),
    max_results: String(X_API.PAGE_SIZE),
    sort_order: 'recency',
    'post.fields': 'attachments,created_at,entities,note_post,possibly_sensitive,public_metrics',
    expansions: 'author_id,attachments.media_keys',
    'user.fields': 'name,profile_image_url,username',
    'media.fields': 'alt_text,media_key,preview_image_url,type,url',
  });
  if (sinceId) params.set('since_id', sinceId);
  if (untilId) params.set('until_id', untilId);
  return `${X_API.BASE_URL}/tweets/search/recent?${params.toString()}`;
};

export const buildXTrendsUrl = (woeid: number): string =>
  `${X_API.BASE_URL}/trends/by/woeid/${woeid}?max_trends=${X_API.MAX_TRENDS}`;

/** X のサイトの検索結果（最新）。鍵が無くても、ここを開けば X のタイムラインを見られる。 */
export const xSearchPageUrl = (keyword: string): string =>
  `https://x.com/search?${new URLSearchParams({ q: toXQuery(keyword), src: 'typed_query', f: 'live' }).toString()}`;

export const X_TRENDS_PAGE_URL = 'https://x.com/explore/tabs/trending';

// ========== 投稿 ID ==========
// X の投稿 ID は上位の桁が発行時刻（ミリ秒）になっている。
const X_EPOCH_MS = 1288834974657;
export const xIdTime = (id: string): number =>
  /^\d{1,19}$/.test(id) ? Number(BigInt(id) >> 22n) + X_EPOCH_MS : 0;

/** 新着だけを取る時の起点。古すぎる ID を渡すと API がエラーを返すので、その時は付けずに取り直す。 */
export const usableSinceId = (id: string | undefined, now: number): string | undefined =>
  id && now - xIdTime(id) < X_API.SINCE_ID_MAX_AGE_MS ? id : undefined;

// ========== 鍵 ==========

/**
 * 貼り付けられた鍵を整える。前後の空白と、一緒にコピーされがちな「Bearer 」を外す。
 * 通信のヘッダーに載せられない文字（全角・改行など）が混ざっていれば null。
 */
export const normalizeXKey = (input: string): string | null => {
  const key = input.trim().replace(/^bearer\s+/i, '');
  return /^[\x21-\x7e]+$/.test(key) ? key : null;
};

// ========== 応答の読み取り ==========

/** 本文の `&` `<` `>` は `&amp;` の形で返ってくるので、元の文字に戻す。 */
export const decodeXText = (text: string): string =>
  text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** 「3分前」の形（Yahoo! 側の表示と同じ）。 */
export const formatAgo = (createdAt: number, now: number): string => {
  const sec = Math.max(0, Math.floor((now - createdAt) / 1000));
  if (sec < 60) return `${sec}秒前`;
  if (sec < 3600) return `${Math.floor(sec / 60)}分前`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}時間前`;
  return `${Math.floor(sec / 86400)}日前`;
};

/** 時刻だけを「23:14」の形で。 */
export const formatClock = (ms: number): string =>
  new Date(ms).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' });

const toMedia = (media: Json): XMedia | null => {
  const type = asText(media.type);
  if (type !== 'photo' && type !== 'video' && type !== 'animated_gif') return null;
  const imageUrl = asText(media.url) || asText(media.preview_image_url);
  return imageUrl.startsWith('https://') ? { type, imageUrl, alt: asText(media.alt_text) || undefined } : null;
};

export const parseXSearch = (json: unknown, now: number): Tweet[] => {
  const root = asObject(json);
  const includes = asObject(root.includes);
  const users = new Map(asList(includes.users).map((u) => [asText(u.id), u]));
  const mediaByKey = new Map(asList(includes.media).map((m) => [asText(m.media_key), m]));

  return asList(root.data)
    .flatMap((post): Tweet[] => {
      const id = asText(post.id);
      const user = asObject(users.get(asText(post.author_id)));
      const username = asText(user.username);
      // 投稿者の名前と @ID は必ず添える決まりなので、分からない投稿は出さない。
      if (!id || !username) return [];

      // 280 字を超える投稿は text が途中で切れていて、全文は note_post に入っている。
      const note = asObject(post.note_post ?? post.note_tweet);
      const isLong = !!asText(note.text);
      const entities = asObject(isLong ? note.entities : post.entities);
      const metrics = asObject(post.public_metrics);
      const mediaKeys = asObject(post.attachments).media_keys;
      const media = (Array.isArray(mediaKeys) ? mediaKeys : [])
        .map((key) => mediaByKey.get(String(key)))
        .flatMap((m) => (m ? (toMedia(m) ?? []) : []));

      const detail: XPostDetail = {
        links: asList(entities.urls).flatMap((u) => {
          const url = asText(u.url);
          return url ? [{ url, displayUrl: asText(u.display_url) || url }] : [];
        }),
        mentions: texts(entities.mentions, 'username'),
        hashtags: texts(entities.hashtags, 'tag'),
        cashtags: texts(entities.cashtags, 'tag'),
        media,
        sensitive: post.possibly_sensitive === true,
        replyCount: asCount(metrics.reply_count),
        repostCount: asCount(metrics.repost_count ?? metrics.retweet_count),
        likeCount: asCount(metrics.like_count),
        viewCount: asCount(metrics.impression_count),
      };
      const createdAt = Date.parse(asText(post.created_at)) || xIdTime(id);

      return [
        {
          id,
          text: decodeXText(isLong ? asText(note.text) : asText(post.text)),
          url: `https://x.com/${username}/status/${id}`,
          timestamp: formatAgo(createdAt, now),
          createdAt,
          author: decodeXText(asText(user.name)) || username,
          handle: `@${username}`,
          iconUrl: asText(user.profile_image_url),
          mediaUrl: media[0]?.imageUrl,
          isBest: false,
          x: detail,
        },
      ];
    })
    .sort(compareNewest);
};

/** 続きがあるか（X は続きがある時だけ next_token を返す）。 */
export const hasNextPage = (json: unknown): boolean => !!asText(asObject(asObject(json).meta).next_token);

export const parseXTrends = (json: unknown): TrendItem[] =>
  asList(asObject(json).data)
    .filter((trend) => asText(trend.trend_name))
    .map((trend, index) => ({
      rank: index + 1,
      keyword: decodeXText(asText(trend.trend_name)),
      state: 'keep' as const,
      postCount: asCount(trend.tweet_count ?? trend.post_count) || undefined,
    }));

// ========== エラー ==========

/** X の応答から、取れなかった理由を決める。 */
export const toXFailure = (
  status: number,
  body: unknown,
  header: (name: string) => string | null,
  now: number,
): XFailure => {
  const problem = asObject(body);
  const type = asText(problem.type);
  if (status === 402 || type.endsWith('/credits-depleted')) return { kind: 'credits' };
  if (type.endsWith('/usage-capped') || type.endsWith('/spend-cap-reached')) return { kind: 'capped' };
  if (status === 401) return { kind: 'unauthorized' };
  if (status === 403) return { kind: 'forbidden' };
  if (status === 429) {
    const waitSec = Number(problem.retry_after ?? header('retry-after'));
    const resetSec = Number(problem.reset ?? header('x-rate-limit-reset'));
    if (waitSec > 0) return { kind: 'rateLimit', retryAt: now + waitSec * 1000 };
    if (resetSec > 0) return { kind: 'rateLimit', retryAt: resetSec * 1000 };
    return { kind: 'rateLimit' };
  }
  if (status === 400) {
    const detail = asText(asList(problem.errors)[0]?.message) || asText(problem.detail);
    return { kind: 'badRequest', detail: detail || undefined };
  }
  return { kind: 'server' };
};

/** 自動更新を続けてよいか。鍵や残高の問題は、直すまで何度呼んでも同じなので止める。 */
export const canAutoRefreshX = (failure: XFailure | null, now: number): boolean => {
  if (!failure || failure.kind === 'network' || failure.kind === 'server') return true;
  return failure.kind === 'rateLimit' && (failure.retryAt ?? 0) <= now;
};

// ========== 本文の表示 ==========

export interface XTextPart {
  text: string;
  /** リンク先。無ければただの文字。 */
  href?: string;
}

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * 本文をリンクと文字に分ける。文字は変えない（X の表示要件: 本文は改変しない・リンクは
 * display_url で見せて t.co へ飛ばす・メンションはプロフィール・ハッシュタグは X の検索へ）。
 * 位置（start/end）は数え方の違いでずれ得るので使わず、文字列の一致で探す。
 */
export const splitXText = (text: string, detail: XPostDetail): XTextPart[] => {
  const displayUrls = new Map(detail.links.map((link) => [link.url, link.displayUrl]));
  const longestFirst = (values: string[]) => [...values].sort((a, b) => b.length - a.length).map(escapeRegExp);
  const patterns = ['https?:\\/\\/t\\.co\\/[A-Za-z0-9]+'];
  if (detail.mentions.length > 0) patterns.push(`[@＠](?:${longestFirst(detail.mentions).join('|')})(?![A-Za-z0-9_])`);
  if (detail.hashtags.length > 0) patterns.push(`[#＃](?:${longestFirst(detail.hashtags).join('|')})`);
  if (detail.cashtags.length > 0) patterns.push(`\\$(?:${longestFirst(detail.cashtags).join('|')})(?![A-Za-z0-9_])`);

  return text
    .split(new RegExp(`(${patterns.join('|')})`, 'gi'))
    .filter(Boolean)
    .map((part): XTextPart => {
      if (/^https?:\/\/t\.co\//i.test(part)) return { text: displayUrls.get(part) ?? part, href: part };
      const name = part.slice(1);
      const isOneOf = (values: string[]) => values.some((v) => v.toLowerCase() === name.toLowerCase());
      if (/^[@＠]/.test(part) && isOneOf(detail.mentions)) return { text: part, href: `https://x.com/${name}` };
      if (/^[#＃]/.test(part) && isOneOf(detail.hashtags)) return { text: part, href: xSearchPageUrl(`#${name}`) };
      if (part.startsWith('$') && isOneOf(detail.cashtags)) return { text: part, href: xSearchPageUrl(part) };
      return { text: part };
    });
};

/** 件数を短く（1.2万 / 12K）。 */
export const compactCount = (count: number, language: 'ja' | 'en'): string =>
  new Intl.NumberFormat(language === 'ja' ? 'ja-JP' : 'en-US', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(count);
