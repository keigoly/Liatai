// src/utils/unsentChanges.ts
// この端末で変えて、まだサーバーへ届いたと確かめられていない保存の鍵の記録。
//
// なぜ必要か:
//   開いただけの端末には、古い値が残っていることがある。「ここで変えた値」と「残っていただけの値」を
//   区別しないと、古い値を送ってほかの端末の変更を消すか、送る前に閉じた変更を消してしまう。
//
// 記録があるのは、サインインしている間だけ（サインアウトで消す）。サインインの確認が終わる前に変えた分は、
// 前回のアカウントの分として残る。

import { SYNC_KEY_MAP } from '../constants/index.ts';
import { loadStorage, saveStorage } from './storage.ts';

const UNSENT_STORAGE_KEY = 'sidestream_sync_unsent_v1';

interface UnsentChanges {
  uid: string;
  keys: string[];
}

const load = () => loadStorage<UnsentChanges | null>(UNSENT_STORAGE_KEY, null);

export const loadUnsent = (): string[] => load()?.keys ?? [];

/** サインインした時に呼ぶ。同じアカウントの記録があれば続きを使い、無ければ firstKeys に印を付けて始める。 */
export function openUnsent(uid: string, firstKeys: string[]): void {
  if (load()?.uid !== uid) saveStorage(UNSENT_STORAGE_KEY, { uid, keys: firstKeys });
}

/** 同期する鍵に印を付ける。サインインしていなければ（記録が無ければ）何もしない。 */
export function markUnsent(keys: string[]): void {
  const saved = load();
  if (!saved) return;
  const synced = keys.filter((key) => key in SYNC_KEY_MAP);
  saveStorage(UNSENT_STORAGE_KEY, { ...saved, keys: [...new Set([...saved.keys, ...synced])] });
}

export function clearUnsent(keys: string[]): void {
  const saved = load();
  if (saved) saveStorage(UNSENT_STORAGE_KEY, { ...saved, keys: saved.keys.filter((key) => !keys.includes(key)) });
}

/** サインアウトした時に呼ぶ。 */
export function forgetUnsent(): void {
  localStorage.removeItem(UNSENT_STORAGE_KEY);
}
