// src/services/realtimeService.ts

import type { Tweet, TweetHashtag, TrendItem, TrendPage, TrendResult, RailArea, FetchTweetsResult, Topic, TrendState, TransitionResult, GraphPeriod, PostPeriod } from '../types/index';
import { generateHashId, parseRelativeTime } from '../utils/helpers';
import { formatPostTime } from '../utils/period';
import { REALTIME_TIMEOUT_MS } from '../constants/index';

// Re-export types for backward compatibility
export type { Tweet, TrendItem, TrendResult, FetchTweetsResult, TrendState, TransitionResult, GraphPeriod };

// ========== JSON エントリ型 ==========
interface JsonEntry {
  id: string | number;
  url?: string;
  displayText?: string;
  displayTextBody?: string;
  name?: string;
  screenName?: string;
  createdAt?: number;
  profileImage?: string;
  likesCount?: number;
  rtCount?: number;
  qtCount?: number;
  replyCount?: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  media?: Array<Record<string, any>>;
  replyScreenName?: string;
  badge?: { show?: boolean; type?: string; color?: string };
  hashtags?: Array<{ text: string; indices: [number, number] }>;
  possiblySensitive?: boolean;
}

// ========== YahooのJSONキーワードハイライト用マーカー除去 ==========
// displayText/displayTextBody、name 等に "START keyword END" 形式で挿入される
// マーカー前後のスペースも消費し、CJK文脈では不要スペースを除去する
const stripYahooMarkers = (text: string): string => {
  // Step 1: マーカー除去（Yahoo実データはタブ区切り: \tSTART\tキーワード\tEND\t）
  let result = text.replace(/\s?START\s?(.*?)\s?END\s?/g, (match, captured, offset, fullStr) => {
    const charBefore = offset > 0 ? fullStr[offset - 1] : '';
    const charAfter = (offset + match.length) < fullStr.length ? fullStr[offset + match.length] : '';
    // ラテン文字/数字間のみスペースを保持（英単語の区切り）
    const needsLeading = /[a-zA-Z0-9]/.test(charBefore);
    const needsTrailing = /[a-zA-Z0-9]/.test(charAfter);
    const content = captured.trim();
    return (needsLeading ? ' ' : '') + content + (needsTrailing ? ' ' : '');
  });
  // Step 2: 不可視文字の正規化（\u3000=全角スペースを含む全Unicode空白を半角化）
  result = result
    .replace(/[\u200B\u200C\u200E\u200F\u2028\u2029\u2060\uFEFF]/g, '')  // ゼロ幅・制御文字除去
    .replace(/[^\S ]/g, ' ');                                             // 全特殊空白→半角スペース
  // Step 3: CJK文字に隣接する不要スペースを除去（\u3001〜: \u3000=全角スペースを除外）
  result = result
    .replace(/([\u3001-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]) +/g, '$1')
    .replace(/ +([\u3001-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF])/g, '$1');
  // Step 4: ハッシュタグ修復（半角・全角両対応: "# tag" → "#tag"）
  result = result.replace(/([#＃])\s+(?=\S)/g, '$1');
  // Step 5: 連続スペース除去
  return result.replace(/ {2,}/g, ' ').trim();
};

// ========== 共通: JSONエントリ → Tweet 変換 ==========
const mapEntryToTweet = (entry: JsonEntry): Tweet => {
  const createdAtMs = entry.createdAt ? entry.createdAt * 1000 : Date.now();
  const now = Date.now();
  const diffSec = Math.floor((now - createdAtMs) / 1000);
  let timestamp = '';
  if (diffSec < 60) timestamp = `${diffSec}秒前`;
  else if (diffSec < 3600) timestamp = `${Math.floor(diffSec / 60)}分前`;
  else if (diffSec < 86400) timestamp = `${Math.floor(diffSec / 3600)}時間前`;
  else timestamp = `${Math.floor(diffSec / 86400)}日前`;

  const rawText = entry.displayTextBody || entry.displayText || '';

  // メディアURL抽出（Yahoo JSON: media[].metaImageUrl がサムネイル）
  let mediaUrl: string | undefined;
  if (entry.media && entry.media.length > 0) {
    const m = entry.media[0];
    mediaUrl = m.metaImageUrl || m.thumbnailUrl || m.url || m.originalUrl;
  }

  return {
    id: String(entry.id),
    text: stripYahooMarkers(rawText),
    url: entry.url || '',
    timestamp,
    createdAt: createdAtMs,
    author: stripYahooMarkers(entry.name || 'Unknown'),
    handle: entry.screenName ? `@${entry.screenName}` : '',
    iconUrl: entry.profileImage || '',
    mediaUrl,
    retweetCount: entry.rtCount ? String(entry.rtCount) : undefined,
    likeCount: entry.likesCount ? String(entry.likesCount) : undefined,
    isBest: false,
    replyTo: entry.replyScreenName ? `@${entry.replyScreenName}` : undefined,
    hashtags: entry.hashtags as TweetHashtag[] | undefined,
  };
};

// ========== 方式1: __NEXT_DATA__ JSON パース ==========
const parseFromJson = (doc: Document): FetchTweetsResult | null => {
  try {
    const scriptEl = doc.getElementById('__NEXT_DATA__');
    if (!scriptEl?.textContent) return null;

    const json = JSON.parse(scriptEl.textContent);
    const pageProps = json?.props?.pageProps;
    if (!pageProps) return null;

    // Yahoo のJSON構造: pageProps.pageData 内にデータがある場合と、pageProps 直下の場合がある
    const dataSource = pageProps.pageData || pageProps;

    // タイムライン
    const entries: JsonEntry[] = dataSource.timeline?.entry;
    if (!Array.isArray(entries) || entries.length === 0) return null;

    const timeline = entries.map(entry => mapEntryToTweet(entry));

    // ベストポスト（Yahoo本家と同じ: 専用フィールドから取得）
    let bestTweet: Tweet | null = null;
    const bestEntry: JsonEntry | undefined = dataSource.bestTweet;
    if (bestEntry) {
      bestTweet = { ...mapEntryToTweet(bestEntry), isBest: true };
    }

    console.log('[parseFromJson] best:', bestTweet ? `${bestTweet.author} (${bestTweet.id})` : 'none', 'timeline:', timeline.length);
    return { best: bestTweet, timeline };
  } catch (e) {
    console.error('[parseFromJson] Parse error:', e);
    return null;
  }
};

// ========== 方式2: DOM パース（フォールバック） ==========
const parseTweetElement = (el: Element): Omit<Tweet, 'isBest'> | null => {
  try {
    const bodyContainer = el.querySelector('[class*="Tweet_bodyContainer__"]');
    let bodyEl = bodyContainer?.querySelector('[class*="Tweet_body__"]');
    if (!bodyEl) bodyEl = el.querySelector('[class*="Tweet_body__"]');
    if (!bodyEl) return null;

    const iconImg = el.querySelector('[class*="Tweet_icon__"] img') as HTMLImageElement;
    const iconUrl = iconImg ? iconImg.src : "";

    let replyTo: string | undefined = undefined;
    const bodyClone = bodyEl.cloneNode(true) as HTMLElement;
    const replySpan = bodyClone.querySelector('[class*="Tweet__reply"]');
    if (replySpan) {
      const replyText = replySpan.textContent || "";
      const match = replyText.match(/@([a-zA-Z0-9_]+)/);
      if (match) replyTo = "@" + match[1];
      replySpan.remove();
    }

    let text = bodyClone.textContent || "";
    text = text
      .replace(/[\u200B\u200C\u200E\u200F\u2028\u2029\u2060\uFEFF]/g, '')  // ゼロ幅・制御文字除去
      .replace(/[^\S ]/g, ' ')                                              // 全特殊空白→半角スペース（\u3000,\u00A0,\t,\n等すべて）
      .replace(/([\u3001-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]) +/g, '$1')    // CJK文字直後のスペース除去
      .replace(/ +([\u3001-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF])/g, '$1')    // CJK文字直前のスペース除去
      .replace(/([#＃])\s+(?=\S)/g, '$1')                                   // ハッシュタグ修復
      .replace(/ {2,}/g, ' ')                                               // 連続スペース→1つ
      .trim();

    const nameEl = el.querySelector('[class*="Tweet_authorName__"]');
    const idEl = el.querySelector('[class*="Tweet_authorID__"]');
    const author = nameEl?.textContent?.trim() || "Unknown";
    const handle = idEl?.textContent?.trim() || "";

    const timeEl = el.querySelector('[class*="Tweet_time__"]');
    const timestamp = timeEl?.textContent?.trim() || "";

    let tweetId = "";
    let url = "";

    const overallLink = el.querySelector('a[href*="/realtime/search/tweet/"]');
    if (overallLink) {
      const href = overallLink.getAttribute('href') || "";
      url = href.startsWith('http') ? href : `https://search.yahoo.co.jp${href}`;
      const match = href.match(/\/tweet\/(\d+)/);
      if (match && match[1]) tweetId = match[1];
    }

    if (!tweetId) {
      const timeLink = timeEl?.querySelector('a');
      if (timeLink) {
        const href = timeLink.getAttribute('href') || "";
        if (!url) url = href;
        const match = href.match(/status\/(\d+)/);
        if (match && match[1]) tweetId = match[1];
      }
    }

    // 「3秒前」や「昨日 18:07」からは正しい時刻が読めないので、番号から出す（保存すると、ずれたまま残る）
    const createdAt = tweetId ? snowflakeIdToTimestamp(tweetId) : parseRelativeTime(timestamp);
    if (!tweetId) tweetId = generateHashId(handle + text);

    const searchScope = bodyContainer || el;
    const potentialImages = Array.from(searchScope.querySelectorAll('img'));
    let mediaUrl: string | undefined = undefined;
    for (const img of potentialImages) {
      if (img.src !== iconUrl && !img.className.includes('emoji')) {
        mediaUrl = img.src;
        break;
      }
    }

    let retweetCount = "", likeCount = "";
    const actionList = el.querySelector('[class*="Tweet_action__"]');
    if (actionList) {
      const items = actionList.querySelectorAll('li');
      items.forEach(item => {
        const link = item.querySelector('a');
        const countSpan = item.querySelector('span');
        if (link && countSpan && countSpan.textContent) {
          const href = link.getAttribute('href') || "";
          if (href.includes('intent/retweet')) retweetCount = countSpan.textContent.trim();
          else if (href.includes('intent/like')) likeCount = countSpan.textContent.trim();
        }
      });
    }

    return {
      id: tweetId,
      text, url, timestamp, createdAt,
      author, handle, iconUrl, mediaUrl, retweetCount, likeCount, replyTo
    };
  } catch {
    return null;
  }
};

// ========== #autosr から最新ツイートをDOM取得 ==========
const parseAutosrFromDom = (doc: Document): Tweet[] => {
  const tweets: Tweet[] = [];
  const container = doc.getElementById('autosr');
  if (!container) return tweets;

  const wrappers = container.querySelectorAll('[class*="Tweet_TweetContainer__"]');
  wrappers.forEach(el => {
    const t = parseTweetElement(el);
    if (t) tweets.push({ ...t, isBest: false });
  });

  console.log('[parseAutosrFromDom] Found', tweets.length, 'autosr tweets');
  return tweets;
};

const parseDomFallback = (doc: Document): FetchTweetsResult => {
  let bestTweet: Tweet | null = null;
  const timelineTweets: Tweet[] = [];
  const idSet = new Set<string>();

  // DOM構造のデバッグ
  const hasBt = !!doc.getElementById('bt');
  const hasAutosr = !!doc.getElementById('autosr');
  const hasSr = !!doc.getElementById('sr');
  const hasNextData = !!doc.getElementById('__NEXT_DATA__');
  console.log('[parseDomFallback] DOM sections: #bt:', hasBt, '#autosr:', hasAutosr, '#sr:', hasSr, '__NEXT_DATA__:', hasNextData);

  // BestTweet クラスで検出（Yahoo本家の構造）
  const bestTweetEl = doc.querySelector('[class*="BestTweet_BestTweet__"]');
  if (bestTweetEl) {
    const bestWrapper = bestTweetEl.querySelector('[class*="Tweet_TweetContainer__"]');
    if (bestWrapper) {
      const t = parseTweetElement(bestWrapper);
      if (t && !idSet.has(t.id)) {
        bestTweet = { ...t, isBest: true };
        idSet.add(t.id);
        console.log('[parseDomFallback] BEST (BestTweet class):', t.author, t.text.substring(0, 50));
      }
    }
  }

  // #bt フォールバック（BestTweet クラスが見つからない場合）
  if (!bestTweet) {
    const btContainer = doc.getElementById('bt');
    if (btContainer) {
      const bestWrapper = btContainer.querySelector('[class*="Tweet_TweetContainer__"]');
      if (bestWrapper) {
        const t = parseTweetElement(bestWrapper);
        if (t && !idSet.has(t.id)) {
          bestTweet = { ...t, isBest: true };
          idSet.add(t.id);
          console.log('[parseDomFallback] BEST (#bt):', t.author, t.text.substring(0, 50));
        }
      }
    }
  }

  // #autosr + #sr
  for (const sectionId of ['autosr', 'sr']) {
    const container = doc.getElementById(sectionId);
    if (container) {
      const wrappers = container.querySelectorAll('[class*="Tweet_TweetContainer__"]');
      const beforeCount = timelineTweets.length;
      wrappers.forEach(el => {
        const t = parseTweetElement(el);
        if (t && !idSet.has(t.id)) {
          timelineTweets.push({ ...t, isBest: false });
          idSet.add(t.id);
        }
      });
      console.log(`[parseDomFallback] #${sectionId}: ${timelineTweets.length - beforeCount} tweets`);
    }
  }

  // セクションIDが無い場合、ページ全体からツイートを取得
  if (timelineTweets.length === 0) {
    const allWrappers = doc.querySelectorAll('[class*="Tweet_TweetContainer__"]');
    console.log('[parseDomFallback] No sections found, scanning full page:', allWrappers.length, 'containers');
    allWrappers.forEach(el => {
      const t = parseTweetElement(el);
      if (t && !idSet.has(t.id)) {
        timelineTweets.push({ ...t, isBest: false });
        idSet.add(t.id);
      }
    });
  }

  console.log('[parseDomFallback] Result: best:', bestTweet?.author || 'none', 'timeline:', timelineTweets.length);
  if (timelineTweets.length > 0) {
    console.log('[parseDomFallback] First 3 timeline:', timelineTweets.slice(0, 3).map(t => `${t.author}: ${t.text.substring(0, 40)}`));
  }

  return { best: bestTweet, timeline: timelineTweets };
};

// ========== メイン: ツイート取得 ==========
export const fetchRealtimeTweets = async (keyword: string, start: number = 1): Promise<FetchTweetsResult> => {
  if (!keyword) return { best: null, timeline: [] };

  try {
    const targetUrl = `https://search.yahoo.co.jp/realtime/search?p=${encodeURIComponent(keyword)}&ei=UTF-8&ord=new${start > 1 ? `&b=${start}` : ''}`;
    console.log('[fetchRealtimeTweets] URL:', targetUrl, 'start:', start);
    const response = await fetch(targetUrl, { signal: AbortSignal.timeout(REALTIME_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);

    const htmlText = await response.text();
    const parser = new DOMParser();
    const doc = parser.parseFromString(htmlText, 'text/html');

    // === 方式1: __NEXT_DATA__ JSON + DOM #autosr（Yahoo本家準拠） ===
    const jsonResult = parseFromJson(doc);

    if (jsonResult && jsonResult.timeline.length > 0) {
      // #autosr の最新ツイートをDOMから取得（JSONには含まれない）
      const autosrTweets = parseAutosrFromDom(doc);

      // autosr のツイートをタイムラインの先頭に追加（重複排除）
      const timelineIds = new Set(jsonResult.timeline.map(t => t.id));
      const bestId = jsonResult.best?.id;
      const uniqueAutosr = autosrTweets.filter(t => !timelineIds.has(t.id) && t.id !== bestId);
      const timeline = [...uniqueAutosr, ...jsonResult.timeline];

      console.log('[fetchRealtimeTweets] JSON+autosr: best:', jsonResult.best?.author, 'autosr:', uniqueAutosr.length, 'timeline:', timeline.length);
      return { best: jsonResult.best, timeline };
    }

    // === 方式2: DOM パース（フォールバック） ===
    console.log('[fetchRealtimeTweets] JSON not found, falling back to DOM');
    return parseDomFallback(doc);

  } catch (error) {
    console.error('[Service] Fetch tweets failed:', error);
    return { best: null, timeline: [], failed: true };
  }
};

// ========== Snowflake ID で特定時刻のツイートを取得（SYNC モード用） ==========
// Twitter Snowflake ID: (timestamp_ms - 1288834974657) << 22
// 放送終了時刻の Snowflake ID を生成し、その直前のツイートをページネーション API で取得する
const TWITTER_EPOCH = 1288834974657n;
export const timestampToSnowflakeId = (timestampMs: number): string => {
  const ts = BigInt(Math.floor(timestampMs));
  return ((ts - TWITTER_EPOCH) << 22n).toString();
};
/** 番号から、投稿した時刻（ミリ秒）を出す。Yahoo! の JSON の時刻と同じく、秒より下は切り捨てる。 */
const snowflakeIdToTimestamp = (id: string): number =>
  Math.floor(Number((BigInt(id) >> 22n) + TWITTER_EPOCH) / 1000) * 1000;
export const fetchTweetsAtTime = async (keyword: string, timestampMs: number): Promise<Tweet[]> => {
  const syntheticId = timestampToSnowflakeId(timestampMs);
  return fetchMoreTweets(keyword, syntheticId, 0);
};

// ========== ページネーション（もっと見る・過去のポスト用） ==========
/** 1 回分（10 件ほど・新しい順）を取る。total は、返ってきた分も含めた、残りの件数。取れなかった時は例外を投げる。 */
const fetchPage = async (keyword: string, query: string, signal?: AbortSignal): Promise<{ entries: JsonEntry[]; total: number }> => {
  const response = await fetch(`https://search.yahoo.co.jp/realtime/api/v1/pagination?p=${encodeURIComponent(keyword)}&rkf=3&${query}&start=`, { signal });
  if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);

  const json = await response.json();
  const entries: JsonEntry[] | undefined = json?.timeline?.entry;
  if (!Array.isArray(entries)) throw new Error('Unexpected response');
  return { entries, total: json.timeline.head?.totalResultsAvailable ?? 0 };
};

/** 指定した投稿より古い分を、1 回分取る。0 件なら続きは無い。取れなかった時は例外を投げる。 */
export const fetchOlderTweets = async (keyword: string, oldestTweetId: string, signal?: AbortSignal, pageIndex: number = 0): Promise<Tweet[]> => {
  const { entries, total } = await fetchPage(keyword, `b=${pageIndex}&oldestTweetId=${oldestTweetId}`, signal);
  console.log('[fetchOlderTweets] entries:', entries.length, 'total:', total);
  return entries.map(entry => mapEntryToTweet(entry));
};

/**
 * 期間の中の投稿を、1 回分取る。oldestTweetId が空なら一番新しい所から、あればその投稿より古い分。
 * left は、この後に残っている件数。取れなかった時は例外を投げる。
 */
export const fetchPastTweets = async (
  keyword: string, { since, until }: PostPeriod, oldestTweetId: string, signal?: AbortSignal,
): Promise<{ tweets: Tweet[]; left: number }> => {
  const { entries, total } = await fetchPage(keyword, `b=0&since=${since}&until=${until}&oldestTweetId=${oldestTweetId}`, signal);
  const tweets = entries.map(mapEntryToTweet).map((tweet) => ({ ...tweet, timestamp: formatPostTime(tweet.createdAt) }));
  return { tweets, left: total - entries.length };
};

export const fetchMoreTweets = async (keyword: string, oldestTweetId: string, pageIndex: number = 0): Promise<Tweet[]> => {
  if (!keyword || !oldestTweetId) return [];

  try {
    return await fetchOlderTweets(keyword, oldestTweetId, undefined, pageIndex);
  } catch (error) {
    console.error('[Service] Fetch more tweets failed:', error);
    return [];
  }
};

// ========== ポスト数グラフ（transition API） ==========
const GRAPH_PARAMS: Record<GraphPeriod, { span: number; interval: number }> = {
  '6h':  { span: 21600,   interval: 900 },
  '24h': { span: 86400,   interval: 3600 },
  '7d':  { span: 604800,  interval: 21600 },
  '30d': { span: 2592000, interval: 86400 },
};

/** ポスト数の推移。取れなかった時は null で返す（本当に 0 件の時と見分けられるように）。 */
export const fetchTransitionGraph = async (keyword: string, period: GraphPeriod = '6h'): Promise<TransitionResult | null> => {
  if (!keyword) return null;

  try {
    const { span, interval } = GRAPH_PARAMS[period];
    const targetUrl = `https://search.yahoo.co.jp/realtime/api/v1/transition?p=${encodeURIComponent(keyword)}&interval=${interval}&span=${span}&samplingRate=100&rkf=3`;
    const response = await fetch(targetUrl, { signal: AbortSignal.timeout(REALTIME_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);

    const json = await response.json();
    const head = json?.tweetTransition?.head;
    const entries = json?.tweetTransition?.entry || [];
    const sentiment = json?.sentimentPieChart;

    return {
      totalCount: head?.totalResultsAvailable || 0,
      entries: entries.map((e: { from: number; to: number; count: number }) => ({
        from: e.from,
        to: e.to,
        count: e.count,
      })),
      positive: sentiment?.positive || 0,
      negative: sentiment?.negative || 0,
    };
  } catch (error) {
    console.error('[Service] Fetch transition graph failed:', error);
    return null;
  }
};

/**
 * NextGenTV サーバーのツイートキャッシュから録画番組のツイートを取得する。
 * サーバーがライブ放送中に自動収集したデータを返す。
 * not_found の場合は従来の Yahoo API フォールバックを使用する。
 */
export const fetchCachedTweets = async (
  keyword: string,
  programStartMs: number,
  programEndMs: number,
): Promise<{ status: string; tweets: Tweet[] }> => {
  try {
    const params = new URLSearchParams({
      keyword,
      program_start_ms: String(programStartMs),
      program_end_ms: String(programEndMs),
    });
    const response = await fetch(`/api/realtime/cached-tweets?${params}`);
    if (!response.ok) return { status: 'not_found', tweets: [] };
    const json = await response.json();
    return {
      status: json.status || 'not_found',
      tweets: (json.tweets || []).map((t: any) => ({
        ...t,
        // サーバーのcreatedAtはms形式なのでそのまま使用
        createdAt: typeof t.createdAt === 'number' ? t.createdAt : Date.now(),
      })),
    };
  } catch {
    console.warn('[realtimeService] Server cache fetch failed, will use Yahoo API');
    return { status: 'not_found', tweets: [] };
  }
};

/** ページに埋め込まれているデータ。読めない時は例外を投げる。 */
const readPageData = (doc: Document) => {
  const { pageProps } = JSON.parse(doc.getElementById('__NEXT_DATA__')?.textContent ?? '').props;
  return pageProps.pageData ?? pageProps;
};

// ========== ジャンルのポスト ==========
/** 語のどれかが入ったポストを検索する。閲覧に注意が要る印の付いたポストは除く。取れなかった時は null で返す。 */
export const fetchTopicPosts = async ({ words, order }: Topic): Promise<Tweet[] | null> => {
  try {
    // 丸かっこの中は、空白で区切った語の「または」になる
    const query = encodeURIComponent(`(${words.join(' ')})`);
    const targetUrl = `https://search.yahoo.co.jp/realtime/search?p=${query}&ei=UTF-8&md=${order === 'hot' ? 'h' : 'l'}`;
    const response = await fetch(targetUrl, { signal: AbortSignal.timeout(REALTIME_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);

    const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
    const entries: JsonEntry[] = readPageData(doc).timeline.entry;
    return entries.filter((entry) => !entry.possiblySensitive).map(mapEntryToTweet);
  } catch (error) {
    console.error('[Service] Fetch topic posts failed:', error);
    return null;
  }
};

// ========== トレンドのページに入っている、人気ポストと電車の遅延 ==========
interface PopularEntry {
  tweetId: string;
  body: string;
  imageUrl?: string;
  rt?: number;
  like?: number;
}

interface TrendPageData {
  poptw: { items: PopularEntry[] };
  delayRail: { tabItems: string[]; areaItems: Record<string, { railName: string }[]> };
}

/** ページの形が変わっていて読めない時は、無しにする。 */
const readOrNothing = <T,>(read: () => T): T | undefined => {
  try {
    return read();
  } catch (error) {
    console.warn('[Service] Unexpected trend page:', error);
    return undefined;
  }
};

const toPopularPost = ({ tweetId, body, imageUrl, rt, like }: PopularEntry): Tweet => ({
  ...mapEntryToTweet({
    id: tweetId,
    url: `https://x.com/i/status/${tweetId}`,
    createdAt: snowflakeIdToTimestamp(tweetId) / 1000,
    rtCount: rt,
    likesCount: like,
    media: imageUrl ? [{ metaImageUrl: imageUrl }] : [],
  }),
  text: body,
  author: '', // 投稿した人の名前とアイコンは、このページに入っていない
});

const readTrendPageData = (doc: Document): Pick<TrendPage, 'popularPosts' | 'railDelays'> => {
  const data = readOrNothing((): TrendPageData => readPageData(doc));
  if (!data) return {};
  return {
    popularPosts: readOrNothing(() => {
      const { items } = data.poptw;
      const posts = items.filter(({ tweetId, body }) => tweetId && body).map(toPopularPost);
      if (items.length > 0 && posts.length === 0) throw new Error('No readable posts');
      return posts;
    }),
    // 読み取れなかっただけなのに「遅れは無い」と出さないように、地域や路線の名前が 1 つでも欠けていれば無しにする
    railDelays: readOrNothing(() => {
      const areas = data.delayRail.tabItems.map((area): RailArea => ({
        area,
        lines: data.delayRail.areaItems[area].map(({ railName }) => railName.trim()),
      }));
      if (areas.length === 0 || areas.some(({ area, lines }) => !area || lines.includes(''))) throw new Error('No readable areas');
      return areas;
    }),
  };
};

/**
 * トレンドの 1〜20 位と、同じページに入っている人気ポスト・電車の遅延。
 * パソコン向けの画面から取る（順位の上下の印が付く）。取れなかった時は 0 件で返す。
 */
export const fetchRealtimeTrends = async (): Promise<TrendPage> => {
  // 省略 (変更なし)
  try {
    const targetUrl = 'https://search.yahoo.co.jp/realtime';
    const response = await fetch(targetUrl, { signal: AbortSignal.timeout(REALTIME_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);

    const htmlText = await response.text();
    const parser = new DOMParser();
    const doc = parser.parseFromString(htmlText, 'text/html');

    let updateTime = "";
    const pageText = doc.body.textContent || "";
    const timeMatch = pageText.match(/(\d{1,2}:\d{2})\s*更新/);
    if (timeMatch) updateTime = timeMatch[1] + "更新";

    const trends: TrendItem[] = [];
    const mobileItems = doc.querySelectorAll('[class*="TrendItem_BuzzWord"]');

    if (mobileItems.length > 0) {
      mobileItems.forEach((item) => {
        const el = item as HTMLElement;
        const rankEl = el.querySelector('[class*="TrendItem_rank"]');
        const rankText = rankEl?.childNodes[0]?.textContent?.trim() || "0";
        const titleEl = el.querySelector('h1');
        const keyword = titleEl?.textContent?.trim() || "";
        const descEl = el.querySelector('[class*="TrendItem_description"]');
        const description = descEl?.textContent?.trim() || "";
        const imgEl = el.querySelector('img');
        const imageUrl = imgEl ? imgEl.src : undefined;

        let state: TrendState = 'keep';
        if (el.querySelector('[class*="TrendItem_new"]')) state = 'new';
        else {
          if (el.querySelector('[class*="TrendItem_hot"]')) state = 'up';
          const svg = el.querySelector('svg');
          if (svg) {
            const fill = svg.getAttribute('fill') || "";
            if (fill.includes('006621') || fill.includes('#006621')) state = 'down';
            else if (fill.includes('e24949') || fill.includes('e60013')) state = 'up';
          }
        }
        if (keyword) trends.push({ rank: parseInt(rankText, 10), keyword, state, imageUrl, description });
      });
    } else {
      // Fallback logic
      const container = doc.querySelector('[class*="Trend_container"]');
      if (container) {
        const items = container.querySelectorAll('li');
        items.forEach((item) => {
          const anchor = item.querySelector('a');
          const spanRank = anchor?.querySelector('span');
          const articleH1 = anchor?.querySelector('article h1');
          let state: TrendState = 'keep';
          const svg = anchor?.querySelector('svg');
          if (svg) {
            const fill = svg.getAttribute('fill') || "";
            if (fill.includes('e60013')) state = 'up';
            else if (fill.includes('006621')) state = 'down';
          }
          if (spanRank && articleH1) {
            trends.push({
              rank: parseInt(spanRank.textContent?.trim() || "0", 10),
              keyword: articleH1.textContent?.trim() || "",
              state
            });
          }
        });
      }
    }

    return { updateTime: updateTime, items: trends.sort((a, b) => a.rank - b.rank), ...readTrendPageData(doc) };
  } catch {
    return { updateTime: "", items: [] };
  }
};

/** トレンドの 1〜100 位。スマートフォン向けの画面が読んでいる一覧で、印は「急上昇」（hotBuzz が 1〜3）だけ。取れなかった時は 0 件で返す。 */
export const fetchTrendRanking = async (): Promise<TrendResult> => {
  try {
    const response = await fetch('https://search.yahoo.co.jp/realtime/api/v1/toptab/trend', { signal: AbortSignal.timeout(REALTIME_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`HTTP Error: ${response.status}`);

    const { time, items } = (await response.json()).response as { time?: string; items: { rank: number; title: string; hotBuzz?: number }[] };
    return {
      updateTime: time ? `${time}更新` : '',
      items: items.map(({ rank, title, hotBuzz }) => ({ rank, keyword: title, state: Number(hotBuzz) > 0 ? 'up' : 'keep' })),
    };
  } catch {
    return { updateTime: '', items: [] };
  }
};
