// src/services/xService.ts
// X の公式 API v2 への通信と、取得先への権限。
//
// api.x.com への接続は**任意の権限（optional_host_permissions）**にしてある。必須権限に足すと、
// 更新した時点で Chrome が拡張を止めて全員に再許可を求めてしまうため。X を使う人だけが、
// 設定で鍵を保存する時に 1 回だけ許可する。
// 鍵は api.x.com へのヘッダーにだけ載せる。画面・ログ・エラーの内容には出さない。

import { STORAGE_KEYS, X_API } from '../constants/index';
import type { TrendItem, Tweet, XFailure } from '../types/index';
import { loadStorage, saveStorage } from '../utils/storage';
import {
  buildXSearchUrl, buildXTrendsUrl, hasNextPage, parseXSearch, parseXTrends, toXFailure, type XSearchRange,
} from '../utils/xApi';

export type XResult<T> = { ok: true; value: T } | { ok: false; failure: XFailure };

// ========== 権限 ==========

const hasPermissionsApi = (): boolean =>
  typeof chrome !== 'undefined' && !!chrome.permissions && typeof chrome.permissions.contains === 'function';

/** X の API へ接続できるか。拡張でない環境（開発サーバ等）では true 扱い（通信は失敗として表示される）。 */
export const hasXPermission = async (): Promise<boolean> => {
  if (!hasPermissionsApi()) return true;
  try {
    return await chrome.permissions.contains({ origins: [X_API.ORIGIN] });
  } catch {
    return false;
  }
};

/** 権限を求める（ボタンのクリックから呼ぶこと。ユーザー操作の中でしか許可ダイアログは出せない）。 */
export const requestXPermission = async (): Promise<boolean> => {
  if (!hasPermissionsApi()) return true;
  try {
    return await chrome.permissions.request({ origins: [X_API.ORIGIN] });
  } catch {
    return false;
  }
};

// ========== 通信 ==========

const request = async (url: string, token: string): Promise<XResult<unknown>> => {
  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      credentials: 'omit', // X にログイン中の Cookie は送らない
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(X_API.TIMEOUT_MS),
    });
    const body: unknown = await response.json().catch(() => null);
    if (response.ok && body !== null) return { ok: true, value: body };
    return {
      ok: false,
      failure: toXFailure(response.status, body, (name) => response.headers.get(name), Date.now()),
    };
  } catch {
    return { ok: false, failure: { kind: 'network' } };
  }
};

/** 最近 7 日間の投稿を新しい順に検索する（1 回に最大 X_API.PAGE_SIZE 件）。 */
export const searchX = async (
  token: string,
  keyword: string,
  range?: XSearchRange,
): Promise<XResult<{ posts: Tweet[]; hasMore: boolean }>> => {
  const result = await request(buildXSearchUrl(keyword, range), token);
  if (!result.ok) return result;
  return { ok: true, value: { posts: parseXSearch(result.value, Date.now()), hasMore: hasNextPage(result.value) } };
};

// ========== トレンド ==========

export interface XTrends {
  /** 取った時刻（ミリ秒）。 */
  at: number;
  items: TrendItem[];
}

const loadCachedTrends = (now: number): XTrends | null => {
  const cached = loadStorage<Partial<XTrends> | null>(STORAGE_KEYS.X_TRENDS_CACHE, null);
  if (!cached || typeof cached.at !== 'number' || !Array.isArray(cached.items) || cached.items.length === 0) return null;
  const age = now - cached.at;
  return age >= 0 && age < X_API.TRENDS_CACHE_MS ? { at: cached.at, items: cached.items } : null;
};

/** 手元のトレンドを捨てる（次の fetchXTrends で取り直す）。 */
export const clearXTrendsCache = (): void => localStorage.removeItem(STORAGE_KEYS.X_TRENDS_CACHE);

/** 日本のトレンド。1 回ごとに費用がかかるので、10 分以内に取ったものがあればそれを使う。 */
export const fetchXTrends = async (token: string): Promise<XResult<XTrends>> => {
  const cached = loadCachedTrends(Date.now());
  if (cached) return { ok: true, value: cached };
  const result = await request(buildXTrendsUrl(X_API.WOEID_JAPAN), token);
  if (!result.ok) return result;
  const trends = { at: Date.now(), items: parseXTrends(result.value) };
  saveStorage(STORAGE_KEYS.X_TRENDS_CACHE, trends);
  return { ok: true, value: trends };
};
