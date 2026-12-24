// src/lib/postLog.ts
// 表示したポストの保存（このデバイスの IndexedDB）。
// さかのぼれる日数を過ぎたポストは Yahoo! から取り直せないので、過去のポストの一覧へは、ここから出す。
// ブラウザの標準の仕組みだけで書き、拡張機能の API には頼らない（ほかのブラウザや、作り直した時にも持っていけるように）

import { DEFAULTS, POST_LOG, STORAGE_KEYS } from '../constants/index.ts';
import type { PostPeriod, Tweet } from '../types/index';
import { dayAfter, dayOf, formatPostTime } from '../utils/period.ts';
import { loadStorage } from '../utils/storage.ts';
import { promisifyRequest } from './tweetCache.ts';

/**
 * 保存する 1 件。書き出したファイルにも、1 行に 1 件この形で並ぶ。
 * ほかの道具でも読めるように、表示の都合の値（「3 分前」や、ベストポストの印）は入れない。
 */
export interface LoggedPost extends Omit<Tweet, 'timestamp' | 'isBest' | 'wasBest'> {
  /** 検索した語（wordOf で揃えたもの）。 */
  word: string;
}

const DB_NAME = 'riatai-post-log';
const DB_VERSION = 1;
const POSTS = 'posts';
const BY_TIME = 'createdAt';
const META = 'meta';
const COUNT = 'count';

// ========== 形を揃える ==========

/** 保存したポストを引く時の語。全角と半角・大文字と小文字・空白の数の違いは、同じ語とみなす。 */
export const wordOf = (keyword: string): string => keyword.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ');

/** 保存する項目だけを取り出す。 */
const toLogged = (word: string, post: Omit<LoggedPost, 'word'>): LoggedPost => {
  const { id, createdAt, text, url, author, handle, iconUrl, mediaUrl, replyTo, retweetCount, likeCount, hashtags } = post;
  return { word, id, createdAt, text, url, author, handle, iconUrl, mediaUrl, replyTo, retweetCount, likeCount, hashtags };
};

const toTweet = (post: LoggedPost): Tweet => ({ ...post, timestamp: formatPostTime(post.createdAt), isBest: false });

/** 同じ語の同じポストは 1 件にまとまり、語ごとに時刻の順で並ぶ。 */
const keyOf = ({ word, createdAt, id }: LoggedPost): [string, number, string] => [word, createdAt, id];

/** ポストの番号があるか。番号の無い投稿は、同じポストかを見分けられず、時刻も確かでない（ページの文字だけから読んだ時）。 */
const hasPostId = ({ id }: { id: string }): boolean => /^\d+$/.test(id);

/** 書き出したファイルの 1 行を読み直す。形が違えば null（ファイルは、手で書き換えられていることも、途中で切れていることもある）。 */
export const parseLogged = (line: string): LoggedPost | null => {
  try {
    const post = JSON.parse(line) as LoggedPost;
    const { mediaUrl = '', replyTo = '', retweetCount = '', likeCount = '', hashtags = [] } = post;
    const texts = [post.word, post.id, post.text, post.author, post.handle, replyTo, retweetCount, likeCount, ...hashtags.map(({ text }) => text)];
    const isValid = texts.every((text) => typeof text === 'string')
      && [post.url, post.iconUrl, mediaUrl].every((url) => url === '' || /^https:\/\//.test(url))
      && hasPostId(post) && Number.isSafeInteger(post.createdAt);
    const word = wordOf(post.word);
    return isValid && word ? toLogged(word, post) : null;
  } catch {
    return null;
  }
};

// ========== 開く ==========

let connection: Promise<IDBDatabase> | undefined;

const connect = async (): Promise<IDBDatabase> => {
  const request = indexedDB.open(DB_NAME, DB_VERSION);
  request.onupgradeneeded = () => {
    request.result.createObjectStore(POSTS, { keyPath: ['word', 'createdAt', 'id'] }).createIndex(BY_TIME, 'createdAt');
    request.result.createObjectStore(META);
  };
  const db = await promisifyRequest(request);
  // ほかのウィンドウが、すべて消す時や新しい版で開く時は、譲って開き直す
  db.onversionchange = () => { db.close(); connection = undefined; };
  db.onclose = () => { connection = undefined; };
  return db;
};

const open = (): Promise<IDBDatabase> => {
  connection ??= connect().catch((error: unknown) => {
    connection = undefined;
    throw error;
  });
  return connection;
};

/** 1 まとまりの読み書き。途中で失敗したら、そのまとまりは 1 件も書かない（一部だけ残ると、件数とずれる）。 */
const withStores = async <T>(mode: IDBTransactionMode, work: (posts: IDBObjectStore, meta: IDBObjectStore) => Promise<T>): Promise<T> => {
  const transaction = (await open()).transaction([POSTS, META], mode);
  const committed = new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
  });
  try {
    const [result] = await Promise.all([work(transaction.objectStore(POSTS), transaction.objectStore(META)), committed]);
    return result;
  } catch (error) {
    // 容量が足りない時などは、もう取り消されていて、その理由は transaction に入っている
    if (transaction.error) throw transaction.error;
    transaction.abort();
    throw error;
  }
};

/** カーソルを進めながら読む。visit が false を返したら、そこで終わる。 */
const walk = <C extends IDBCursor>(request: IDBRequest<C | null>, visit: (cursor: C) => boolean): Promise<void> =>
  new Promise((resolve, reject) => {
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      if (!request.result || !visit(request.result)) resolve();
    };
  });

// ========== 保存する ==========

const readCount = async (meta: IDBObjectStore): Promise<number> => (await promisifyRequest<number | undefined>(meta.get(COUNT))) ?? 0;

/** まとめて書く。前からあるポストは中身を新しくし、上限を超えた分は古いポストから消す。 */
const putPosts = (batch: LoggedPost[]): Promise<void> =>
  withStores('readwrite', async (posts, meta) => {
    // 全部を数え直すと、100 万件で何秒もかかる。書くたびに、初めてのポストの数だけを足しておく
    let added = 0;
    for (const post of batch) {
      const known = posts.count(keyOf(post));
      known.onsuccess = () => { added += 1 - known.result; };
      posts.put(post);
    }
    const count = await readCount(meta) + added; // 頼んだ順に返ってくるので、ここまでに数え終わっている
    let excess = count - POST_LOG.MAX_POSTS;
    if (excess > 0) {
      await walk(posts.index(BY_TIME).openKeyCursor(), (cursor) => {
        posts.delete(cursor.primaryKey);
        if (--excess === 0) return false;
        cursor.continue();
        return true;
      });
    }
    meta.put(Math.min(count, POST_LOG.MAX_POSTS), COUNT);
  });

/** 表示したポストを保存する（設定で切れる）。保存できなくても、表示は続ける。 */
export const logPosts = async (keyword: string, posts: Tweet[]): Promise<void> => {
  if (posts.length === 0 || !loadStorage(STORAGE_KEYS.SAVE_POSTS, DEFAULTS.SAVE_POSTS)) return;
  try {
    const word = wordOf(keyword);
    await putPosts(posts.filter(hasPostId).map((post) => toLogged(word, post)));
  } catch (error) {
    console.error('Failed to save posts:', error);
  }
};

// ========== 読む ==========

/** 期間の中の保存したポストを、新しい順に count 件まで。after があれば、その次に古いものから。left は、この後に残っている件数。 */
export const readLog = (
  keyword: string, { since, until }: PostPeriod, after: Tweet | undefined, count: number,
): Promise<{ tweets: Tweet[]; left: number }> => {
  const word = wordOf(keyword);
  const end = after ? [word, after.createdAt, after.id] : [word, (until + 1) * 1000];
  const range = IDBKeyRange.bound([word, since * 1000], end, false, true);
  return withStores('readonly', async (posts) => {
    const total = await promisifyRequest(posts.count(range));
    const tweets: Tweet[] = [];
    await walk(posts.openCursor(range, 'prev'), (cursor) => {
      tweets.push(toTweet(cursor.value as LoggedPost));
      if (tweets.length === count) return false;
      cursor.continue();
      return true;
    });
    return { tweets, left: total - tweets.length };
  });
};

/** before（ミリ秒）より前のポストを保存してある日（'YYYY-MM-DD'）。新しい順。 */
export const loggedDays = (keyword: string, before: number): Promise<string[]> => {
  const word = wordOf(keyword);
  return withStores('readonly', async (posts) => {
    const days: string[] = [];
    await walk(posts.openKeyCursor(IDBKeyRange.bound([word], [word, before], false, true)), (cursor) => {
      const day = dayOf((cursor.key as ReturnType<typeof keyOf>)[1]);
      days.unshift(day);
      cursor.continue([word, dayAfter(day)]); // その日の残りは飛ばす
      return true;
    });
    return days;
  });
};

export const countLog = (): Promise<number> => withStores('readonly', (_, meta) => readCount(meta));

/**
 * すべて消す。中身だけを消すと、ブラウザが片付けるまでかえって容量が増えるので、置き場ごと消す。
 * 開けなくなった置き場も消せるように、先に開かない（開いている接続は、消す知らせを受けて自分で閉じる）。
 */
export const clearLog = async (): Promise<void> => {
  await promisifyRequest(indexedDB.deleteDatabase(DB_NAME));
};

// ========== 書き出す・読み込む ==========

/** 保存したポストを全部、1 行に 1 件の JSON で書き出す。1 行目は、形式の名前と版。 */
export const exportLog = async (): Promise<Blob> => {
  const parts: BlobPart[] = [`${JSON.stringify({ format: POST_LOG.FORMAT, version: POST_LOG.VERSION })}\n`];
  let range: IDBKeyRange | undefined;
  for (;;) {
    const batch = await withStores('readonly', (posts) => promisifyRequest<LoggedPost[]>(posts.getAll(range, POST_LOG.BATCH_SIZE)));
    if (batch.length === 0) break;
    // 束ごとに Blob にして、全部の文字列をメモリに溜めない
    parts.push(new Blob([batch.map((post) => `${JSON.stringify(post)}\n`).join('')]));
    range = IDBKeyRange.lowerBound(keyOf(batch[batch.length - 1]), true);
  }
  return new Blob(parts, { type: 'application/jsonl' });
};

/** ファイルの中身を 1 行ずつ。空の行は飛ばす。 */
async function* linesOf(file: Blob): AsyncGenerator<string> {
  const reader = file.stream().pipeThrough(new TextDecoderStream()).getReader();
  let rest = '';
  for (;;) {
    const { done, value = '' } = await reader.read();
    const lines = (rest + value).split('\n');
    rest = done ? '' : lines.pop()!;
    yield* lines.filter(Boolean);
    if (done) return;
  }
}

/** 書き出したファイルを、いまの保存に足す。onProgress には、読み込んだ件数を渡す。違う形式や、知らない版なら例外を投げる。 */
export const importLog = async (file: Blob, onProgress: (count: number) => void): Promise<number> => {
  const lines = linesOf(file);
  const { format, version } = JSON.parse((await lines.next()).value ?? '{}') as { format?: string; version?: number };
  if (format !== POST_LOG.FORMAT || !version || version > POST_LOG.VERSION) throw new Error(`Unknown format: ${format} ${version}`);

  let batch: LoggedPost[] = [];
  let count = 0;

  const flush = async () => {
    await putPosts(batch);
    count += batch.length;
    batch = [];
    onProgress(count);
  };

  for await (const line of lines) {
    const post = parseLogged(line);
    if (post) batch.push(post);
    if (batch.length === POST_LOG.BATCH_SIZE) await flush();
  }
  if (batch.length > 0) await flush();
  return count;
};
