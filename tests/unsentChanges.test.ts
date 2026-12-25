// まだ届いていない変更の記録と、中身の比べ方の回帰テスト。
//
// 背景: 開いただけ・サインインしただけの端末が、残っていた古い設定を送り、ほかの端末の変更を消していた。
// 「ここで変えて、まだ届いていない物」だけに印を付け、印のある物だけを送る。
//
// 実行: npm test （Node の型ストリップ・依存追加なし）

import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { STORAGE_KEYS } from '../src/constants/index.ts';
import { pickChanged, sameJson } from '../src/utils/syncMerge.ts';
import { clearUnsent, forgetUnsent, loadUnsent, markUnsent, openUnsent } from '../src/utils/unsentChanges.ts';

const { THEME_COLOR, FONT_SIZE, NG_SETTINGS, SEARCH_HISTORY, PANES } = STORAGE_KEYS;
const saved = new Map<string, string>();
globalThis.localStorage = {
  getItem: (key: string) => saved.get(key) ?? null,
  setItem: (key: string, value: string) => void saved.set(key, value),
  removeItem: (key: string) => void saved.delete(key),
} as Storage;
beforeEach(() => saved.clear());

test('サインインしていない間は、印を付けない', () => {
  markUnsent([THEME_COLOR]);
  assert.deepEqual(Object.keys(loadUnsent()), []);
});

test('初めてサインインした時は、渡した鍵に印を付けて始める', () => {
  openUnsent('a', [NG_SETTINGS, SEARCH_HISTORY]);
  assert.deepEqual(Object.keys(loadUnsent()), [NG_SETTINGS, SEARCH_HISTORY]);
});

test('開き直しても、同じアカウントなら、送れていない分だけが残る', () => {
  openUnsent('a', [NG_SETTINGS]);
  clearUnsent([NG_SETTINGS], loadUnsent());
  markUnsent([THEME_COLOR]);
  openUnsent('a', [NG_SETTINGS]);
  assert.deepEqual(Object.keys(loadUnsent()), [THEME_COLOR]);
});

test('送った後にまた変えた物は、送った分が届いても、印が残る', () => {
  openUnsent('a', []);
  markUnsent([THEME_COLOR, FONT_SIZE]);
  const sent = loadUnsent();
  markUnsent([THEME_COLOR]); // 返事を待つ間に、また変えた（同じ値に戻した時も、最後に選んだ物として送る）
  clearUnsent([THEME_COLOR, FONT_SIZE], sent);
  assert.deepEqual(Object.keys(loadUnsent()), [THEME_COLOR]);
  clearUnsent([THEME_COLOR], loadUnsent());
  assert.deepEqual(loadUnsent(), {});
});

test('別のアカウントには、前のアカウントの印を持ち込まない', () => {
  openUnsent('a', []);
  markUnsent([THEME_COLOR]);
  openUnsent('b', [NG_SETTINGS]);
  assert.deepEqual(Object.keys(loadUnsent()), [NG_SETTINGS]);
});

test('サインアウトすると、印は消え、付かなくなる', () => {
  openUnsent('a', []);
  markUnsent([THEME_COLOR]);
  forgetUnsent();
  markUnsent([FONT_SIZE]);
  assert.deepEqual(Object.keys(loadUnsent()), []);
});

test('同じ鍵は 1 つにまとめ、同期しない鍵には付けない', () => {
  openUnsent('a', []);
  markUnsent([THEME_COLOR, PANES]);
  markUnsent([THEME_COLOR, FONT_SIZE]);
  assert.deepEqual(Object.keys(loadUnsent()), [THEME_COLOR, FONT_SIZE]);
});

test('項目の並びだけが違う物は、同じ中身とみなす。一覧の並びは区別する', () => {
  const tabs = [{ tab: 'ranking', isOn: true }, { tab: 'rail', isOn: false }];
  const fromServer = [{ isOn: true, tab: 'ranking' }, { isOn: false, tab: 'rail' }];
  assert.ok(sameJson(tabs, fromServer));
  assert.ok(!sameJson(tabs, [...tabs].reverse()));
  // サーバーから戻って並びが変わっただけの側ではなく、本当に変えた側を選ぶ
  const changed = [{ tab: 'ranking', isOn: false }, { tab: 'rail', isOn: false }];
  assert.deepEqual(pickChanged(tabs, fromServer, changed), changed);
});
