// src/utils/shareLink.ts
// ポストの番号の並びを、共有リンクの文字にする。番号に戻すのは、受け取るページ（SHARE.URL）。
//
// 形: <版>.<詰めた番号>.<確かめの文字>
//   版           … いまは 1。詰め方を変える時に増やす（送ったリンクは後に残るので、受け取るページは、前の版も読めるままにする）
//   詰めた番号   … 件数・差の桁数・いちばん古い番号・隣との差（Rice 符号）を続けて並べ、base64url にした物
//   確かめの文字 … 途中で切れたリンクに気づくための 3 文字。英数字だけにする（記号で終わるリンクから、最後の記号を外すアプリがある）

import { SHARE } from '../constants/index.ts';

const VERSION = '1';
const COUNT_BITS = 8;
const SHIFT_BITS = 6;
const ID_BITS = 63;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const CHECK_LETTERS = 62; // 終わりの記号 2 つは、確かめの文字には使わない
const CHECK_LENGTH = 3;

const bitsOf = (value: bigint | number, length: number): string => value.toString(2).padStart(length, '0');

/** 差の下 shift 桁は 2 進数のまま、それより上は 1 の個数で表す。差の大きさがそろっているほど短くなる。 */
const riceOf = (gap: bigint, shift: number): string => {
  const width = BigInt(shift);
  const low = gap & ((1n << width) - 1n);
  return `${'1'.repeat(Number(gap >> width))}0${shift > 0 ? bitsOf(low, shift) : ''}`;
};

/** 全部の差が、いちばん短く収まる桁数。 */
const bestShift = (gaps: bigint[]): number => {
  const lengths = Array.from({ length: ID_BITS }, (_, shift) =>
    gaps.reduce((sum, gap) => sum + Number(gap >> BigInt(shift)) + 1 + shift, 0));
  return lengths.indexOf(Math.min(...lengths));
};

const checkOf = (text: string): string => {
  let hash = 0x811c9dc5; // FNV-1a
  for (const letter of text) hash = Math.imul(hash ^ letter.charCodeAt(0), 0x01000193) >>> 0;
  return Array.from({ length: CHECK_LENGTH }, (_, i) => LETTERS[Math.floor(hash / CHECK_LETTERS ** i) % CHECK_LETTERS]).join('');
};

/** 番号は 1〜SHARE.MAX_POSTS 件。渡した順は残らず、開いた時は古い順に並ぶ。 */
export const packIds = (ids: string[]): string => {
  const [oldest, ...rest] = [...new Set(ids)].map(BigInt).sort((a, b) => (a < b ? -1 : 1));
  if (oldest === undefined || rest.length >= SHARE.MAX_POSTS) throw new RangeError(`1〜${SHARE.MAX_POSTS} 件まで: ${ids.length}`);
  const gaps = rest.map((id, i) => id - (rest[i - 1] ?? oldest) - 1n);
  const shift = bestShift(gaps);
  const bits = bitsOf(rest.length, COUNT_BITS) + bitsOf(shift, SHIFT_BITS) + bitsOf(oldest, ID_BITS) + gaps.map((gap) => riceOf(gap, shift)).join('');
  const body = bits.replace(/.{1,6}/g, (six) => LETTERS[parseInt(six.padEnd(6, '0'), 2)]);
  return `${VERSION}.${body}.${checkOf(`${VERSION}.${body}`)}`;
};
