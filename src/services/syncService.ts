// src/services/syncService.ts
// Firestoreとの同期サービス
//
// 合わせるのは、サーバーの中身を確かめられた時だけ。送るのは、合わせた結果がサーバーと違う時だけ。
//   設定             この端末で変えて、まだ届いていない項目は手元を残す。ほかはサーバーに合わせる
//   登録ワード・フォルダ  前に同期した時の中身（基準）と比べて、両方の変更を残す
//   検索履歴         まだ届いていない変更があれば、同じように両方を残す。無ければサーバーに合わせる
//   NG設定           両方の分を足し合わせ、消した物（墓標）を引く

import {
  doc, setDoc, deleteDoc, onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import type { Unsubscribe } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { SYNC_DEBOUNCE_MS, STORAGE_KEYS, DEFAULTS, SYNC_KEY_MAP } from '../constants/index';
import { loadStorage, saveStorage } from '../utils/storage';
import {
  sameJson, mergeNgSettings, mergeRegisteredWords,
  merge3RegisteredWords, merge3Folders, merge3SearchHistory, mergeFoldersWithoutBase, dropDeletedFolders,
} from '../utils/syncMerge';
import {
  collectIds, diffDeleted, isTombstoneDoc, mergeTombstones, tombstoneIdSet, type Tombstone,
} from '../utils/tombstones';
import { clearUnsent, forgetUnsent, loadUnsent, markUnsent, openUnsent } from '../utils/unsentChanges';
import type { NgSettings, RegisteredItem, FolderItem } from '../types/index';

// ========== 墓標（tombstone）==========
// mergeArrayById は union なので「リモートに無い＝削除」を表現できない。削除を明示的な事実
// として doc の `deleted` フィールドで運ぶ。ローカルにも持って push のたびに載せ直す
// （相手が deleted 未対応でも、こちらの push で書き戻るので収束する）。

const TOMBSTONE_STORAGE_KEY = 'sidestream_sync_tombstones';
const TOMBSTONE_UID_KEY = 'sidestream_sync_tombstones_uid'; // 墓標を付けたアカウント

function loadTombstones(): Record<string, Tombstone[]> {
  try {
    const raw = localStorage.getItem(TOMBSTONE_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, Tombstone[]>) : {};
  } catch {
    return {};
  }
}

function saveTombstones(all: Record<string, Tombstone[]>): void {
  try {
    localStorage.setItem(TOMBSTONE_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // 保存できない環境でも同期そのものは続ける
  }
}

export function getTombstones(docName: string): Tombstone[] {
  return loadTombstones()[docName] ?? [];
}

/** 墓標を積む（既存へマージして保存し、マージ後の全量を返す）。 */
export function addTombstones(docName: string, tombs: Tombstone[]): Tombstone[] {
  if (!isTombstoneDoc(docName) || tombs.length === 0) return getTombstones(docName);
  const all = loadTombstones();
  const merged = mergeTombstones(all[docName] ?? [], tombs, Date.now());
  all[docName] = merged;
  saveTombstones(all);
  return merged;
}

// ========== 同期の基準（base）==========
// 登録ワード/フォルダ/検索履歴は 3-way マージ（utils/syncMerge.ts の merge3*）で合わせる。そのための
// 「最後にサーバと一致していた値」をアカウントごとに保存する。更新するのは
// ①リモートを取り込んだとき（＝リモートの値）②push が成功したとき（＝送った値）だけ。
// base が無い（この版で初めて同期する）ときだけ従来の union 系で合わせる。

const BASE_DOCS = ['registeredWords', 'folders', 'searchHistory'] as const;
type BaseDoc = (typeof BASE_DOCS)[number];
const isBaseDoc = (docName: string): docName is BaseDoc =>
  (BASE_DOCS as readonly string[]).includes(docName);

// 基準はアカウント単位（別アカウントでサインインし直したときに前の基準を使わない）。
let currentUid: string | null = null;
const BASE_KEY_PREFIX = 'sidestream_sync_base_v1:';
const baseKey = (docName: string) => `${BASE_KEY_PREFIX}${currentUid ?? '-'}:${docName}`;

function loadBase<T>(docName: string): T | null {
  if (!currentUid) return null;
  try {
    const raw = localStorage.getItem(baseKey(docName));
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function saveBase(docName: string, value: unknown): void {
  if (!currentUid || !isBaseDoc(docName)) return;
  try {
    localStorage.setItem(baseKey(docName), JSON.stringify(value ?? []));
  } catch {
    // 保存できなくても同期は続ける（次回は base 無し＝従来の合わせ方になるだけ）
  }
}

// ドキュメント全体を push する doc → そのローカルストレージキー（push 直前に最新値を読み直すため）
const WHOLE_DOC_STORAGE_KEY: Record<string, string> = Object.fromEntries(
  Object.entries(SYNC_KEY_MAP)
    .filter(([, v]) => !v.field)
    .map(([storageKey, v]) => [v.doc, storageKey])
);

/** 端末にまだ何も保存していない時の、ドキュメント全体の値。 */
const emptyDoc = (docName: string): unknown => (docName === 'ngSettings' ? DEFAULTS.NG_SETTINGS : []);

// settingsドキュメントのリモートフィールド名 → ローカルストレージキーのマッピング（モジュール定数）
const SETTINGS_FIELD_TO_KEY: Record<string, string> = Object.fromEntries(
  Object.entries(SYNC_KEY_MAP)
    .filter(([, v]) => v.doc === 'settings' && v.field)
    .map(([storageKey, v]) => [v.field!, storageKey])
);

// デバイスIDの取得（なければ生成）
function getDeviceId(): string {
  let deviceId = localStorage.getItem(STORAGE_KEYS.DEVICE_ID);
  if (!deviceId) {
    deviceId = crypto.randomUUID();
    localStorage.setItem(STORAGE_KEYS.DEVICE_ID, deviceId);
  }
  return deviceId;
}

const deviceId = getDeviceId();

// デバウンス用タイマー管理
const debounceTimers: Record<string, number> = {};

// アクティブなスナップショットリスナーのunsubscribe関数群
let activeUnsubscribes: Unsubscribe[] = [];

// サーバーの中身を確かめられている doc。つながっていない間は、端末の中の控え（古いことがある）しか
// 見えないので、合わせることも送ることもしない
const liveDocs = new Set<string>();

// サーバーに断られた doc。送り直しても同じなので、次にこの端末で変えるまで送らない
const refusedDocs = new Set<string>();

// 聞き取りを断られた doc。聞き取りはそこで終わるので、次にこの端末で変えた時に聞き直す
const endedDocs = new Set<string>();

/** この端末で変えた値を送る。送る前に閉じても、つながらなくても、印が残るので次に確かめられた時に送る。 */
export function pushToRemote(storageKey: string): void {
  const docName = SYNC_KEY_MAP[storageKey].doc;
  markUnsent([storageKey]);
  refusedDocs.delete(docName);
  if (endedDocs.delete(docName) && currentUid) listen(currentUid, docName);
  schedulePush(docName);
}

/** 続けて変えた分をまとめるため、少し待ってから送る。 */
function schedulePush(docName: string): void {
  window.clearTimeout(debounceTimers[docName]);
  debounceTimers[docName] = window.setTimeout(() => push(docName), SYNC_DEBOUNCE_MS);
}

async function push(docName: string): Promise<void> {
  const uid = currentUid;
  if (!uid || !liveDocs.has(docName)) return;

  const unsent = loadUnsent();
  // 設定は、変えた項目だけを送る（ほかの項目は、ほかの端末で変わっているかもしれない）
  const keys = docName === 'settings'
    ? Object.keys(unsent).filter(key => SYNC_KEY_MAP[key]?.field && localStorage.getItem(key) !== null)
    : [WHOLE_DOC_STORAGE_KEY[docName]];
  if (keys.length === 0) return;

  const docRef = doc(db, 'users', uid, 'sync', docName);
  const stamp = { updatedAt: Date.now(), sourceDeviceId: deviceId, serverUpdatedAt: serverTimestamp() };
  try {
    if (docName === 'settings') {
      const data = Object.fromEntries(keys.map(key => [SYNC_KEY_MAP[key].field, loadStorage(key, null)]));
      await setDoc(docRef, { data, ...stamp }, { merge: true });
    } else {
      // 削除を伝えるため墓標を常に載せる（相手が未対応なら無視されるだけ）。
      const data = loadStorage(keys[0], emptyDoc(docName));
      await setDoc(docRef, { data, deleted: getTombstones(docName), ...stamp });
      if (currentUid === uid) saveBase(docName, data);
    }
    if (currentUid === uid) clearUnsent(keys, unsent);
  } catch (err) {
    refusedDocs.add(docName);
    console.error(`[Sync] Failed to push ${docName}:`, err);
  }
}

/**
 * 設定画面の「リセット」「初期化」で、保存してある値を消す前に呼ぶ。
 * サインインしていれば、開き直した後に、消したことをほかの端末へも伝える。
 */
export function markErased(storageKeys: string[]): void {
  if (!currentUid) return;
  markUnsent(storageKeys);
  // NG は両方の分を足し合わせるので、墓標が無いと戻ってくる
  if (storageKeys.includes(STORAGE_KEYS.NG_SETTINGS)) {
    const ids = collectIds('ngSettings', loadStorage(STORAGE_KEYS.NG_SETTINGS, null));
    addTombstones('ngSettings', diffDeleted(ids, [], Date.now()));
  }
}

/**
 * 設定画面の「インポート」で、値を入れ替える前に呼ぶ。サインインしていれば、開き直した後にほかの端末へも送る。
 * 検索履歴だけは足し合わせる（書き出した後に検索した語を、消したとみなさない）。
 */
export function markImported(storageKey: string): void {
  markUnsent([storageKey]);
  if (storageKey === STORAGE_KEYS.SEARCH_HISTORY) forgetHistoryBases();
}

/**
 * サインアウトした時に呼ぶ。次は別のアカウントかもしれないので、まだ届いていない変更の印を消す。
 * サインアウトしている間に消した検索履歴は、クラウドからは消さない。
 */
export function forgetChanges(): void {
  forgetUnsent();
  forgetHistoryBases();
}

/** 検索履歴の基準を消す。次に合わせる時は、どちらかにある語をすべて残す。 */
function forgetHistoryBases(): void {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(BASE_KEY_PREFIX) && key.endsWith(':searchHistory')) localStorage.removeItem(key);
  }
}

/**
 * 「初期化」で、前に同期した時の基準も消す。残っていると、次にサインインした時に「この端末で消した」と
 * みなして、クラウドの分まで消す。いまサインインしているアカウントの分は、消したことを伝えるために残す。
 */
export function forgetBases(): void {
  for (const key of Object.keys(localStorage)) {
    const isCurrent = currentUid && key.startsWith(`${BASE_KEY_PREFIX}${currentUid}:`);
    if (key.startsWith(BASE_KEY_PREFIX) && !isCurrent) localStorage.removeItem(key);
  }
}

/**
 * リモートからローカルへのマージ処理。
 * 戻り値 true＝マージ結果がリモートと違う（＝こちらにしか無い変更がある）ので push が要る。
 */
function mergeRemoteToLocal(docName: string, remoteData: unknown, remoteDeleted: Tombstone[]): boolean {
  const unsent = loadUnsent();

  if (docName === 'settings') {
    const remote = (remoteData ?? {}) as Record<string, unknown>;
    let needsPush = false;
    for (const [field, storageKey] of Object.entries(SETTINGS_FIELD_TO_KEY)) {
      if (!(storageKey in unsent)) {
        if (field in remote) saveStorage(storageKey, remote[field]);
      } else if (sameJson(loadStorage(storageKey, null), remote[field])) {
        clearUnsent([storageKey], unsent);
      } else {
        needsPush = true;
      }
    }
    return needsPush;
  }

  // リモートの墓標を自分の墓標へ取り込み、合算した集合でマージ結果から削除分を引く。
  const deleted = tombstoneIdSet(
    isTombstoneDoc(docName) ? addTombstones(docName, remoteDeleted) : []
  );
  const storageKey = WHOLE_DOC_STORAGE_KEY[docName];
  const isUnsent = storageKey in unsent;
  // 同じ物が両方にある時と並び順は、まだ届いていない変更があれば手元を、無ければリモートを優先する
  const byPriority = <T>(local: T, remote: T): [T, T, number, number] =>
    isUnsent ? [local, remote, 1, 0] : [remote, local, 1, 0];

  const local = loadStorage<unknown>(storageKey, emptyDoc(docName));
  let merged: unknown = remoteData;
  switch (docName) {
    case 'ngSettings':
      merged = mergeNgSettings(...byPriority(local as NgSettings, remoteData as NgSettings), deleted);
      break;
    case 'registeredWords': {
      const remote = ((remoteData as RegisteredItem[]) ?? []).filter(w => !deleted.has(w.id));
      const base = loadBase<RegisteredItem[]>(docName);
      merged = base
        ? merge3RegisteredWords(base, local as RegisteredItem[], remote, deleted)
        : mergeRegisteredWords(...byPriority(local as RegisteredItem[], remote), deleted);
      saveBase(docName, remote);
      break;
    }
    case 'folders': {
      const remote = dropDeletedFolders((remoteData as FolderItem[]) ?? [], deleted);
      const base = loadBase<FolderItem[]>(docName);
      // base が無いとき（この版で初めて同期）: この端末にしか無いフォルダは残し、両方に在る
      // フォルダの中身はリモートに合わせる（旧版の union が元フォルダに残した移動済みワードを掃除する）。
      merged = base
        ? merge3Folders(base, local as FolderItem[], remote, deleted)
        : mergeFoldersWithoutBase(local as FolderItem[], remote, deleted);
      saveBase(docName, remote);
      break;
    }
    case 'searchHistory':
      if (isUnsent) merged = merge3SearchHistory(loadBase<string[]>(docName) ?? [], local as string[], remoteData as string[]);
      saveBase(docName, remoteData);
      break;
  }
  saveStorage(storageKey, merged);
  // 墓標で引く前のリモートと比べる（消したのにリモートに残っている分も、送って消す）
  if (!sameJson(merged, remoteData)) return true;
  clearUnsent([storageKey], unsent);
  return false;
}

// スナップショットコールバックの登録用
type SyncCallback = (docName: string) => void;
let syncCallbacks: SyncCallback[] = [];

/**
 * 同期変更のコールバックを登録
 * リモートからの変更が適用された後に呼ばれる
 */
export function onSyncChange(callback: SyncCallback): () => void {
  syncCallbacks.push(callback);
  return () => {
    syncCallbacks = syncCallbacks.filter(cb => cb !== callback);
  };
}

/**
 * スナップショットリスナーを開始
 * リモートの変更をリアルタイムで監視し、ローカルにマージ
 */
export function startSyncListeners(uid: string): void {
  stopSyncListeners(); // 既存リスナーをクリア
  currentUid = uid;
  // このアカウントにサインインした直後は、設定はクラウドの値にそろえ、ほかは手元の分も残して合わせる
  openUnsent(uid, Object.values(WHOLE_DOC_STORAGE_KEY));
  // 墓標は、付けたアカウントの物。別のアカウントに替わったら捨てる（残すと、そちらにある同じ語まで消える）
  if (loadStorage(TOMBSTONE_UID_KEY, uid) !== uid) localStorage.removeItem(TOMBSTONE_STORAGE_KEY);
  saveStorage(TOMBSTONE_UID_KEY, uid);

  const docNames = ['settings', 'ngSettings', 'registeredWords', 'folders', 'searchHistory'];
  for (const docName of docNames) listen(uid, docName);
}

/** ドキュメント 1 つの変更を監視する。 */
function listen(uid: string, docName: string): void {
  const docRef = doc(db, 'users', uid, 'sync', docName);
  const unsubscribe = onSnapshot(docRef, { includeMetadataChanges: true }, (snapshot) => {
    if (snapshot.metadata.fromCache) {
      liveDocs.delete(docName);
      return;
    }
    liveDocs.add(docName);
    if (snapshot.metadata.hasPendingWrites) return; // 自分の書き込みが届いてから合わせる

    let needsPush = true;
    if (snapshot.exists()) {
      const { data, deleted } = snapshot.data();
      needsPush = mergeRemoteToLocal(docName, data, Array.isArray(deleted) ? (deleted as Tombstone[]) : []);
    } else {
      // サーバーにまだ無い（初めてのサインイン）。この端末の分をすべて送る
      markUnsent(Object.keys(SYNC_KEY_MAP).filter(key => SYNC_KEY_MAP[key].doc === docName));
    }
    // こちらにしか無い変更（未送信の編集・この端末だけのフォルダ）が残ったら、合わせた結果を返す。
    // 相手の変更は取り込み済みなので上書きにはならない。
    if (needsPush && !refusedDocs.has(docName)) schedulePush(docName);

    // コールバック通知
    for (const cb of syncCallbacks) {
      cb(docName);
    }
  }, (err) => {
    liveDocs.delete(docName);
    endedDocs.add(docName);
    console.error(`[Sync] Snapshot error for ${docName}:`, err);
  });

  activeUnsubscribes.push(unsubscribe);
}

/**
 * スナップショットリスナーを停止
 * syncCallbacks は React フックが管理するため、ここではクリアしない
 */
export function stopSyncListeners(): void {
  for (const unsub of activeUnsubscribes) {
    unsub();
  }
  activeUnsubscribes = [];
  currentUid = null;
  liveDocs.clear();
  refusedDocs.clear();
  endedDocs.clear();

  // デバウンス中の書き込みをキャンセル（サインアウト後のstale writeを防止）
  for (const timerId of Object.values(debounceTimers)) {
    window.clearTimeout(timerId);
  }
  Object.keys(debounceTimers).forEach(k => delete debounceTimers[k]);
}

/**
 * 同期コールバックを全クリア（アンマウント時のみ呼び出す）
 */
export function clearSyncCallbacks(): void {
  syncCallbacks = [];
}

/**
 * 1.3.0〜1.3.3 がサーバーに書いていた、アカウントの情報の控え（メールアドレス・名前・画像のリンク）を消す。
 * どこからも読んでいなかった。画面に出す名前と画像は、サインインの情報から取る。
 */
export async function removeUserProfile(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'profile', 'info'));
  } catch (err) {
    console.error('[Sync] Failed to remove unused profile:', err);
  }
}
