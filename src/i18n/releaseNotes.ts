// src/i18n/releaseNotes.ts
// 新しい版になった後、最初に開いた時に出す更新内容（components/WhatsNew.tsx）。
// 新しい版を出す時は、一番上に書き足す。書かないまま版の番号だけを上げると、tests/releaseNotes.test.ts で止まる

import type { Language } from './translations';

interface ReleaseNoteItem {
  title: string;
  text: string;
}

export interface ReleaseNote {
  version: string;
  items: Record<Language, ReleaseNoteItem>[];
}

/** 新しい順。 */
export const RELEASE_NOTES: ReleaseNote[] = [
  {
    version: '2.0.1',
    items: [
      {
        ja: { title: '「最前面」オフで元の大きさに戻ります', text: '「最前面」をオフにすると、大きなウィンドウは元の大きさに、最大化していた時は最大化で戻ります。' },
        en: { title: 'Window size restored after "On top"', text: 'Turning off "On top" now returns large windows to their previous size, and maximized windows return maximized.' },
      },
      {
        ja: { title: '「最前面」オフで並べた画面が戻ります', text: '「最前面」をオンにしてからオフに戻しても、横に並べた画面が減らなくなりました。' },
        en: { title: 'Panels return after "On top"', text: 'When you turn "On top" on and back off, you no longer lose any side-by-side panels.' },
      },
      {
        ja: { title: '古いベストポストが残り続けません', text: 'ポストの多い言葉を検索している時も、前のベストポストが一番上に残り続けることがなくなりました。' },
        en: { title: 'Old best posts no longer stick', text: 'In busy searches, old best posts no longer stay stuck at the top.' },
      },
      {
        ja: { title: '止まった時に「再試行」が出ます', text: '新しいポストを取れない状態が続くと、最後に取れた時刻と「再試行」ボタンが出ます。' },
        en: { title: '"Try again" when posts can\'t load', text: 'If new posts can\'t be loaded for a while, you\'ll see the last time posts loaded and a "Try again" button.' },
      },
      {
        ja: { title: '更新のお知らせが出ます', text: '拡張機能が新しくなると、最初に開いた時にこの画面で更新内容をお知らせします。' },
        en: { title: 'See what\'s new after updates', text: 'After the extension updates, this screen appears the first time you open it to show what changed.' },
      },
    ],
  },
  {
    version: '2.0.0',
    items: [
      {
        ja: { title: '画面を横に並べる', text: 'サイドパネルの端を横に引っ張って「＋」を押すと、同じ画面を最大6画面まで並べられます。数はウィンドウの幅で変わります。' },
        en: { title: 'Side-by-side panels', text: 'Drag the side panel edge wider and press "+" to add up to 6 panels. How many fit depends on window width.' },
      },
      {
        ja: { title: '過去のポスト', text: '検索した画面の「過去のポスト」から日付と時刻を決めると、その間のポストを読めます。30日前までさかのぼれます。' },
        en: { title: 'Past posts', text: 'Read posts from up to 30 days ago by opening "Past posts" in a search panel and setting a date and time range.' },
      },
      {
        ja: { title: 'トレンドのタブ', text: '「人気ポスト」「電車の遅延」「エンタメ」「スポーツ」「アニメ・ゲーム」が増えました。出すタブと順番は設定で選べます。' },
        en: { title: 'Trend tabs', text: 'Trends now include "Popular posts", "Train delays", "Entertainment", "Sports", and "Anime & games". Choose which tabs appear and their order in settings.' },
      },
      {
        ja: { title: '表示したポストの保存', text: '検索で表示したポストをこのデバイスに保存でき、外へは送りません。保存した分は30日より前も「過去のポスト」で見られます。' },
        en: { title: 'Save displayed posts', text: 'Save posts shown in search on this device without sending them anywhere. View saved posts older than 30 days in "Past posts".' },
      },
      {
        ja: { title: '最前面', text: '「新しいウィンドウで開く」で開いたウィンドウを、ほかのウィンドウやアプリより手前に表示し続けられます。' },
        en: { title: 'On top', text: 'Keep windows opened with "Open in new window" in front of other windows and apps.' },
      },
    ],
  },
];

/** まだ見せていない更新内容。前に見た版より新しい分だけを出し、見たことが無ければ全部を出す。 */
export const unseenNotes = <T extends { version: string }>(notes: T[], seenVersion: string | null): T[] =>
  notes.filter(({ version }) => seenVersion === null || version.localeCompare(seenVersion, undefined, { numeric: true }) > 0);
