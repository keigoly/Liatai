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
  marks: Record<string, string>; // 保存の鍵 → 印を付けるたびに変わる番号
}

const load = () => loadStorage<UnsentChanges | null>(UNSENT_STORAGE_KEY, null);

const newMarks = (keys: string[]) => Object.fromEntries(keys.map((key) => [key, crypto.randomUUID()]));

export const loadUnsent = (): Record<string, string> => load()?.marks ?? {};

/** サインインした時に呼ぶ。同じアカウントの記録があれば続きを使い、無ければ firstKeys に印を付けて始める。 */
export function openUnsent(uid: string, firstKeys: string[]): void {
  if (load()?.uid !== uid) saveStorage(UNSENT_STORAGE_KEY, { uid, marks: newMarks(firstKeys) });
}

/** 同期する鍵に印を付ける。サインインしていなければ（記録が無ければ）何もしない。 */
export function markUnsent(keys: string[]): void {
  const saved = load();
  if (!saved) return;
  const synced = keys.filter((key) => key in SYNC_KEY_MAP);
  saveStorage(UNSENT_STORAGE_KEY, { ...saved, marks: { ...saved.marks, ...newMarks(synced) } });
}

/** 届いた鍵の印を消す。seen は、届いた値を読んだ時の印。その後にまた変えた物は、番号が違うので残る。 */
export function clearUnsent(keys: string[], seen: Record<string, string>): void {
  const saved = load();
  if (!saved) return;
  const left = Object.entries(saved.marks).filter(([key, mark]) => !keys.includes(key) || mark !== seen[key]);
  saveStorage(UNSENT_STORAGE_KEY, { ...saved, marks: Object.fromEntries(left) });
}

/** サインアウトした時に呼ぶ。 */
export function forgetUnsent(): void {
  localStorage.removeItem(UNSENT_STORAGE_KEY);
}
