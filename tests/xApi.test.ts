// X の公式 API v2 への問い合わせと、応答の読み取りの回帰テスト。
// 応答の形は公式の定義（https://api.x.com/2/openapi.json・2.175）に合わせてある。
//
// 実行: npm test （Node の型ストリップ・依存追加なし）

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildXSearchUrl, buildXTrendsUrl, canAutoRefreshX, compactCount, hasNextPage, normalizeXKey, parseXSearch, parseXTrends,
  splitXText, toXFailure, toXQuery, trendToKeyword, usableSinceId, xIdTime, xSearchPageUrl,
} from '../src/utils/xApi.ts';

const NOW = Date.parse('2026-12-22T03:00:00.000Z');
const RESPONSE = {
  data: [
    {
      id: '2003000000000000001',
      author_id: '11',
      created_at: '2026-12-22T02:58:00.000Z',
      text: '晴れ &amp; くもり @tenki_jp #天気 https://t.co/abc123 https://t.co/pic999',
      possibly_sensitive: false,
      attachments: { media_keys: ['3_1'] },
      public_metrics: { repost_count: 12, reply_count: 3, like_count: 45, quote_count: 1, bookmark_count: 0, impression_count: 6789 },
      entities: {
        hashtags: [{ start: 17, end: 20, tag: '天気' }],
        mentions: [{ start: 7, end: 16, id: '99', username: 'tenki_jp' }],
        urls: [
          { start: 21, end: 44, url: 'https://t.co/abc123', display_url: 'example.com/a', expanded_url: 'https://example.com/a' },
          { start: 45, end: 68, url: 'https://t.co/pic999', display_url: 'pic.x.com/pic999', expanded_url: 'https://x.com/i/1' },
        ],
      },
    },
    { id: '2003000000000000002', author_id: '12', created_at: '2026-12-22T02:59:30.000Z', text: '新しい方' },
    { id: '2003000000000000003', author_id: '居ない', created_at: '2026-12-22T02:59:59.000Z', text: '投稿者が分からない' },
  ],
  includes: {
    users: [
      { id: '11', name: '山田 &amp; 天気', username: 'yamada', profile_image_url: 'https://pbs.twimg.com/profile_images/1/a_normal.jpg' },
      { id: '12', name: '佐藤', username: 'sato' },
    ],
    media: [{ media_key: '3_1', type: 'photo', url: 'https://pbs.twimg.com/media/a.jpg', alt_text: '空の写真' }],
  },
  meta: { newest_id: '2003000000000000003', oldest_id: '2003000000000000001', result_count: 3, next_token: 'abc' },
};

test('buildXSearchUrl: 公式の項目名で、10 件・新しい順を頼む', () => {
  const url = new URL(buildXSearchUrl('天気　東京 ＃雨'));
  assert.equal(url.origin + url.pathname, 'https://api.x.com/2/tweets/search/recent');
  assert.equal(url.searchParams.get('query'), '天気 東京 #雨');
  assert.equal(url.searchParams.get('max_results'), '10');
  assert.equal(url.searchParams.get('sort_order'), 'recency');
  assert.ok(url.searchParams.get('post.fields')?.split(',').includes('note_post'));
  assert.equal(url.searchParams.has('since_id'), false);
});

test('buildXSearchUrl: 新着は since_id、続きは until_id', () => {
  assert.equal(new URL(buildXSearchUrl('a', { sinceId: '5' })).searchParams.get('since_id'), '5');
  assert.equal(new URL(buildXSearchUrl('a', { untilId: '5' })).searchParams.get('until_id'), '5');
});

test('buildXTrendsUrl: 日本のトレンドを 50 件', () => {
  assert.equal(buildXTrendsUrl(23424856), 'https://api.x.com/2/trends/by/woeid/23424856?max_trends=50');
});

test('parseXSearch: 新しい順に並べ、投稿者が分からない投稿は出さない', () => {
  assert.deepEqual(parseXSearch(RESPONSE, NOW).map((p) => p.id), ['2003000000000000002', '2003000000000000001']);
});

test('parseXSearch: 投稿者・件数・画像・時刻を読む', () => {
  const post = parseXSearch(RESPONSE, NOW)[1];
  assert.equal(post.author, '山田 & 天気');
  assert.equal(post.handle, '@yamada');
  assert.equal(post.url, 'https://x.com/yamada/status/2003000000000000001');
  assert.equal(post.timestamp, '2分前');
  assert.ok(post.text.startsWith('晴れ & くもり'));
  assert.deepEqual(post.x?.media, [{ type: 'photo', imageUrl: 'https://pbs.twimg.com/media/a.jpg', alt: '空の写真' }]);
  assert.equal(post.mediaUrl, 'https://pbs.twimg.com/media/a.jpg');
  assert.deepEqual([post.x?.replyCount, post.x?.repostCount, post.x?.likeCount, post.x?.viewCount], [3, 12, 45, 6789]);
});

test('parseXSearch: 古い項目名（retweet_count・note_tweet）で返ってきても読める', () => {
  const [post] = parseXSearch({
    data: [{
      id: '2003000000000000009', author_id: '11', text: '途中まで…',
      note_tweet: { text: '長い全文 #長文', entities: { hashtags: [{ start: 5, end: 8, tag: '長文' }] } },
      public_metrics: { retweet_count: 7 },
    }],
    includes: { users: RESPONSE.includes.users },
  }, NOW);
  assert.equal(post.text, '長い全文 #長文');
  assert.deepEqual(post.x?.hashtags, ['長文']);
  assert.equal(post.x?.repostCount, 7);
});

test('parseXSearch: 長い投稿は note_post の全文を出す', () => {
  const [post] = parseXSearch({
    data: [{ id: '2003000000000000009', author_id: '11', text: '途中まで…', note_post: { text: '全文' } }],
    includes: { users: RESPONSE.includes.users },
  }, NOW);
  assert.equal(post.text, '全文');
});

test('parseXSearch / parseXTrends: 0 件・形が違う応答は空', () => {
  for (const body of [null, 'x', [], {}, { meta: { result_count: 0 } }, { data: null }]) {
    assert.deepEqual(parseXSearch(body, NOW), []);
    assert.deepEqual(parseXTrends(body), []);
  }
});

test('hasNextPage', () => {
  assert.equal(hasNextPage(RESPONSE), true);
  assert.equal(hasNextPage({ meta: { result_count: 2 } }), false);
  assert.equal(hasNextPage(null), false);
});

test('parseXTrends: 順位を付け、件数が無いものは無いままにする', () => {
  assert.deepEqual(
    parseXTrends({ data: [{ trend_name: '#天気', tweet_count: 12345 }, { trend_name: '冬至' }] }),
    [
      { rank: 1, keyword: '#天気', state: 'keep', postCount: 12345 },
      { rank: 2, keyword: '冬至', state: 'keep', postCount: undefined },
    ],
  );
});

test('trendToKeyword: 空白を含むトレンド名は引用符でくくる', () => {
  assert.equal(trendToKeyword('Merry Christmas'), '"Merry Christmas"');
  assert.equal(trendToKeyword('#天気'), '#天気');
});

test('toXQuery / xSearchPageUrl: 全角の記号と空白を X の書き方にそろえる', () => {
  assert.equal(toXQuery('  ＃雨　＠tenki_jp  '), '#雨 @tenki_jp');
  assert.equal(xSearchPageUrl('＃雨'), 'https://x.com/search?q=%23%E9%9B%A8&src=typed_query&f=live');
});

test('normalizeXKey: 「Bearer 」と空白を外す。使えない文字が混ざれば null', () => {
  assert.equal(normalizeXKey('  Bearer AAAA%2Bbbb%3D \n'), 'AAAA%2Bbbb%3D');
  assert.equal(normalizeXKey('AAAA'), 'AAAA');
  assert.equal(normalizeXKey('　ＡＡ'), null);
  assert.equal(normalizeXKey('AA BB'), null);
  assert.equal(normalizeXKey(''), null);
});

test('usableSinceId: 7 日の期限に近い ID は付けない', () => {
  const idAt = (ms: number) => String(BigInt(ms - 1288834974657) << 22n);
  assert.equal(xIdTime(idAt(NOW)), NOW);
  const recent = idAt(NOW - 86400000);
  assert.equal(usableSinceId(recent, NOW), recent);
  assert.equal(usableSinceId(idAt(NOW - 6.5 * 86400000), NOW), undefined);
  assert.equal(usableSinceId(undefined, NOW), undefined);
});

const failure = (status: number, body: unknown = null, headers: Record<string, string> = {}) =>
  toXFailure(status, body, (name) => headers[name] ?? null, NOW);

test('toXFailure: 公式のエラーの種類を見分ける', () => {
  assert.deepEqual(failure(401, { title: 'Unauthorized', type: 'about:blank' }), { kind: 'unauthorized' });
  assert.deepEqual(failure(402, { type: 'https://api.x.com/2/problems/credits-depleted' }), { kind: 'credits' });
  assert.deepEqual(failure(403, { type: 'https://api.x.com/2/problems/client-forbidden' }), { kind: 'forbidden' });
  assert.deepEqual(failure(429, { type: 'https://api.x.com/2/problems/usage-capped' }), { kind: 'capped' });
  assert.deepEqual(failure(403, { type: 'https://api.x.com/2/problems/spend-cap-reached' }), { kind: 'capped' });
  assert.deepEqual(failure(503), { kind: 'server' });
});

test('toXFailure: 呼びすぎの時は、いつから再試行できるかを読む', () => {
  assert.deepEqual(failure(429, { retry_after: 30 }), { kind: 'rateLimit', retryAt: NOW + 30000 });
  assert.deepEqual(failure(429, null, { 'retry-after': '10' }), { kind: 'rateLimit', retryAt: NOW + 10000 });
  assert.deepEqual(failure(429, null, { 'x-rate-limit-reset': String(NOW / 1000 + 60) }), { kind: 'rateLimit', retryAt: NOW + 60000 });
  assert.deepEqual(failure(429), { kind: 'rateLimit' });
});

test('toXFailure: 検索ワードの誤りは X の説明を添える', () => {
  assert.deepEqual(failure(400, { errors: [{ message: 'missing EOF' }], detail: 'invalid' }), { kind: 'badRequest', detail: 'missing EOF' });
});

test('canAutoRefreshX: 直すまで同じ結果になる失敗では自動更新を止める', () => {
  assert.equal(canAutoRefreshX(null, NOW), true);
  assert.equal(canAutoRefreshX({ kind: 'network' }, NOW), true);
  assert.equal(canAutoRefreshX({ kind: 'server' }, NOW), true);
  for (const kind of ['unauthorized', 'credits', 'capped', 'forbidden', 'badRequest'] as const) {
    assert.equal(canAutoRefreshX({ kind }, NOW), false);
  }
  assert.equal(canAutoRefreshX({ kind: 'rateLimit', retryAt: NOW + 1 }, NOW), false);
  assert.equal(canAutoRefreshX({ kind: 'rateLimit', retryAt: NOW }, NOW), true);
});

test('splitXText: 本文の文字は変えず、リンクだけ付ける', () => {
  const post = parseXSearch(RESPONSE, NOW)[1];
  const parts = splitXText(post.text, post.x!);
  assert.deepEqual(parts.filter((p) => p.href), [
    { text: '@tenki_jp', href: 'https://x.com/tenki_jp' },
    { text: '#天気', href: 'https://x.com/search?q=%23%E5%A4%A9%E6%B0%97&src=typed_query&f=live' },
    { text: 'example.com/a', href: 'https://t.co/abc123' },
    { text: 'pic.x.com/pic999', href: 'https://t.co/pic999' },
  ]);
  const raw = parts.map((p) => (p.href?.startsWith('https://t.co/') ? p.href : p.text)).join('');
  assert.equal(raw, post.text);
});

test('splitXText: 似た名前は長い方を優先し、X が挙げていないものはリンクにしない', () => {
  const detail = { ...parseXSearch(RESPONSE, NOW)[1].x!, mentions: ['abc'], hashtags: ['雨', '雨雲'], cashtags: ['AAPL'] };
  assert.deepEqual(splitXText('@abc @abcd #雨雲 #晴 $AAPL $5', detail).filter((p) => p.href).map((p) => p.text), ['@abc', '#雨雲', '$AAPL']);
});

test('compactCount', () => {
  assert.equal(compactCount(12345, 'ja'), '1.2万');
  assert.equal(compactCount(12345, 'en'), '12.3K');
  assert.equal(compactCount(999, 'ja'), '999');
});
