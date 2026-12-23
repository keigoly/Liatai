// src/hooks/useXAccess.ts
// X の公式 API を使うための鍵と、接続の許可。
// 鍵はこのデバイスの localStorage にだけ置く（同期・エクスポートの対象に入れない）。

import { useCallback, useEffect, useMemo, useState } from 'react';
import { STORAGE_KEYS } from '../constants/index';
import { clearXTrendsCache, hasXPermission, requestXPermission } from '../services/xService';
import { loadStorage, saveStorage } from '../utils/storage';
import { normalizeXKey } from '../utils/xApi';

export interface XAccess {
  /** すぐに使える鍵。鍵が無い・許可が無い・確認中の時は null。 */
  token: string | null;
  hasKey: boolean;
  /** X を使うのに足りないもの。 */
  missing: 'key' | 'permission' | null;
  /** 許可があるかを確かめている間（起動直後の一瞬）。 */
  isChecking: boolean;
  /** 鍵を保存し、許可を求める。ボタンのクリックから呼ぶこと。 */
  saveKey: (input: string) => Promise<'saved' | 'invalid' | 'notAllowed'>;
  removeKey: () => void;
  /** 許可だけを求め直す。ボタンのクリックから呼ぶこと。 */
  allow: () => Promise<void>;
}

const loadKey = (): string | null => {
  const saved = loadStorage<unknown>(STORAGE_KEYS.X_BEARER_TOKEN, null);
  return typeof saved === 'string' ? normalizeXKey(saved) : null;
};

export function useXAccess(): XAccess {
  const [key, setKey] = useState<string | null>(loadKey);
  const [isPermitted, setIsPermitted] = useState<boolean | null>(null);

  // 別のウィンドウ（サイドパネル⇔ポップアップ）での許可・取り消し・鍵の変更にも追従する
  useEffect(() => {
    let alive = true;
    const check = () => {
      hasXPermission().then((ok) => {
        if (alive) setIsPermitted(ok);
      });
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === STORAGE_KEYS.X_BEARER_TOKEN) setKey(loadKey());
    };
    check();
    const permissions = typeof chrome !== 'undefined' ? chrome.permissions : undefined;
    permissions?.onAdded?.addListener(check);
    permissions?.onRemoved?.addListener(check);
    window.addEventListener('storage', handleStorage);
    return () => {
      alive = false;
      permissions?.onAdded?.removeListener(check);
      permissions?.onRemoved?.removeListener(check);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const allow = useCallback(async () => setIsPermitted(await requestXPermission()), []);

  const saveKey = useCallback(async (input: string) => {
    const next = normalizeXKey(input);
    if (!next) return 'invalid' as const;
    saveStorage(STORAGE_KEYS.X_BEARER_TOKEN, next);
    setKey(next);
    const allowed = await requestXPermission();
    setIsPermitted(allowed);
    return allowed ? ('saved' as const) : ('notAllowed' as const);
  }, []);

  const removeKey = useCallback(() => {
    localStorage.removeItem(STORAGE_KEYS.X_BEARER_TOKEN);
    clearXTrendsCache();
    setKey(null);
  }, []);

  return useMemo(
    () => ({
      token: isPermitted ? key : null,
      hasKey: key !== null,
      missing: key === null ? ('key' as const) : isPermitted === false ? ('permission' as const) : null,
      isChecking: key !== null && isPermitted === null,
      saveKey,
      removeKey,
      allow,
    }),
    [key, isPermitted, saveKey, removeKey, allow],
  );
}
