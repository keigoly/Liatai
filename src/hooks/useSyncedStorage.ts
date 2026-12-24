// src/hooks/useSyncedStorage.ts
// Firestore同期付きストレージフック（useLocalStorageのドロップイン置換）

import { useState, useEffect, useRef } from 'react';
import { loadStorage, saveStorage } from '../utils/storage';
import { useAuthContext } from '../contexts/AuthContext';
import { pushToRemote, onSyncChange, addTombstones } from '../services/syncService';
import { collectIds, diffDeleted, isTombstoneDoc } from '../utils/tombstones';
import { SYNC_KEY_MAP } from '../constants/index';

// 同じキーを使っている他の場所へ、変わった値を伝える（ほかのウィンドウへは、storage イベントで伝わる）。
// 画面を横に並べると、登録ワードの一覧が同時に 2 つ以上出る。伝えないと、後から保存した方がもう片方の変更を消してしまう。
type PeerListener = (value: unknown, json: string) => void;
const peers = new Map<string, Set<PeerListener>>();

/**
 * ローカルストレージ + Firestore同期付きの状態管理フック
 * useLocalStorageと同じシグネチャ — ドロップイン置換可能
 * 未サインイン時はuseLocalStorageと完全同一の動作
 */
export function useSyncedStorage<T>(
  key: string,
  defaultValue: T,
): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => loadStorage(key, defaultValue));
  const { isSignedIn } = useAuthContext();
  // 最後に確かめた値。これと違う値になった時だけ、ここで変えたとみなす。
  // 開いただけ・サインインしただけの値を送ると、ほかの端末で変えた分を古い値で消してしまう
  const knownJsonRef = useRef<string | null>(null);
  const syncMapping = SYNC_KEY_MAP[key];
  // 直前の値に含まれていた id。push 直前に差分を取って「このデバイスで消えたもの」を墓標にする。
  // リモート適用の経路でも更新するので、リモート由来の消滅を二重に墓標化しない。
  const prevIdsRef = useRef<string[]>(
    syncMapping && isTombstoneDoc(syncMapping.doc) ? collectIds(syncMapping.doc, value) : []
  );

  // 最後に伝え合った値。同じ値を伝え返さないために覚えておく
  const sharedJsonRef = useRef<string | null>(null);
  // 他の場所から受け取った値。クラウドへ送るのは、変えた側だけが行う
  const receivedRef = useRef<{ value: T } | null>(null);
  useEffect(() => {
    const receive: PeerListener = (next, json) => {
      if (json === sharedJsonRef.current) return;
      sharedJsonRef.current = json;
      receivedRef.current = { value: next as T };
      setValue(next as T);
    };
    const receiveFromWindow = (e: StorageEvent) => {
      if (e.key === key && e.newValue !== null) receive(JSON.parse(e.newValue), e.newValue);
    };
    const listeners = peers.get(key) ?? new Set<PeerListener>();
    peers.set(key, listeners.add(receive));
    window.addEventListener('storage', receiveFromWindow);
    return () => {
      listeners.delete(receive);
      window.removeEventListener('storage', receiveFromWindow);
    };
  }, [key]);

  // ローカルストレージへの保存
  useEffect(() => {
    const json = JSON.stringify(value);
    if (json === sharedJsonRef.current) return; // 受け取った値は、変えた側が保存している
    const isFirst = sharedJsonRef.current === null; // 開いた時の値は保存してあったものなので、伝えなくてよい
    sharedJsonRef.current = json;
    saveStorage(key, value);
    if (!isFirst) peers.get(key)?.forEach((receive) => receive(value, json));
  }, [key, value]);

  // Firestoreへのプッシュ（ここで変えた時だけ。サインインしていなければ、送る側で止まる）
  useEffect(() => {
    const isReceived = receivedRef.current?.value === value;
    receivedRef.current = null;
    const json = JSON.stringify(value);
    const isChanged = knownJsonRef.current !== null && json !== knownJsonRef.current;
    knownJsonRef.current = json;
    if (!syncMapping) return;

    // ローカル起因で消えた id を墓標にする（＝相手に「消した」を伝える）。
    // 他の場所で変えた分は、そちらが墓標を付けて送る。ここでは次の差分の基準だけを合わせる
    // （サインインしていない時も合わせる。残すと、サインインした時に、ここで消したとみなす）
    if ((isSignedIn || isReceived) && isTombstoneDoc(syncMapping.doc)) {
      const nextIds = collectIds(syncMapping.doc, value);
      if (!isReceived) addTombstones(syncMapping.doc, diffDeleted(prevIdsRef.current, nextIds, Date.now()));
      prevIdsRef.current = nextIds;
    }

    if (isChanged && !isReceived) pushToRemote(key);
  }, [key, value, isSignedIn, syncMapping]);

  // リモートからの変更を監視
  useEffect(() => {
    if (!isSignedIn || !syncMapping) return;

    const unsubscribe = onSyncChange((docName) => {
      if (docName !== syncMapping.doc) return;

      // localStorageから最新値を再読み込み（syncServiceが既にマージ済み）
      const updated = loadStorage(key, defaultValue);
      const json = JSON.stringify(updated);
      if (json === knownJsonRef.current) return;
      knownJsonRef.current = json;
      // リモート適用の結果を基準に更新する（この消滅は相手発なので墓標を作り直さない）。
      if (isTombstoneDoc(syncMapping.doc)) {
        prevIdsRef.current = collectIds(syncMapping.doc, updated);
      }
      setValue(updated);
    });

    return unsubscribe;
  }, [isSignedIn, syncMapping, key, defaultValue]);

  return [value, setValue];
}
