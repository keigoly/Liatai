// 表示したポストの保存のうち、語と、書き出したファイルの読み直しのテスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLogged, wordOf, type LoggedPost } from '../src/lib/postLog.ts';

const post: LoggedPost = {
  word: '地震', id: '2001', createdAt: 1766500000000, text: '本文 #地震', url: 'https://x.com/a/status/2001', author: '名前', handle: '@a',
  iconUrl: 'https://pbs.twimg.com/a.jpg', mediaUrl: undefined, replyTo: undefined, retweetCount: '3', likeCount: undefined, hashtags: [{ text: '地震', indices: [3, 6] }],
};
const read = (value: unknown) => parseLogged(JSON.stringify(value));

test('全角と半角・大文字と小文字・空白の数の違いは、同じ語とみなす', () => {
  assert.equal(wordOf('  ＃Ｍ１　グランプリ '), '#m1 グランプリ');
  assert.equal(wordOf('ﾗｰﾒﾝ'), wordOf('ラーメン'));
  assert.notEqual(wordOf('地震 東京'), wordOf('地震東京'));
});

test('書き出した 1 行は、元の 1 件に戻る。知らない項目は落とす', () => {
  assert.deepEqual(read(post), post);
  assert.deepEqual(read({ ...post, word: '地 震　', later: 1 }), { ...post, word: '地 震' });
});

test('途中で切れた行と、形の違う行は読まない', () => {
  assert.equal(parseLogged(JSON.stringify(post).slice(0, 60)), null);
  for (const line of ['', 'null', '[]', '1']) assert.equal(parseLogged(line), null);
  const broken = [
    { word: ' ' }, { word: undefined }, { id: 2001 }, { id: '' }, { createdAt: '2026-12-24' }, { createdAt: 1.5 }, { text: null }, { handle: undefined },
    { url: 'javascript:alert(1)' }, { url: undefined }, { iconUrl: 'http://example.com/a.jpg' }, { mediaUrl: 'data:text/html,x' },
    { replyTo: 1 }, { likeCount: { a: 1 } }, { hashtags: 'x' }, { hashtags: [null] }, { hashtags: [{ text: 1 }] },
  ];
  for (const patch of broken) assert.equal(read({ ...post, ...patch }), null, JSON.stringify(patch));
});
