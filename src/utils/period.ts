// src/utils/period.ts
// 過去のポストを見る期間（作る・ずらす・見せ方・読み直し）の純粋関数

import { PAST } from '../constants/index.ts';
import type { Language } from '../i18n/translations';
import type { PostPeriod } from '../types/index';

/** 日付と時刻の入力欄の値。時刻は空でもよい。 */
export interface PeriodFields {
  /** 'YYYY-MM-DD' */
  day: string;
  /** 'HH:MM'。空なら、その日の始まりから。 */
  from: string;
  /** 'HH:MM'。空なら、その日の終わりまで。 */
  to: string;
}

const DAY_MS = 86400000;
const MIDNIGHT = '00:00';

const twoDigits = (n: number): string => String(n).padStart(2, '0');
const toSeconds = (date: Date): number => Math.floor(date.getTime() / 1000);
const toDay = (date: Date): string => `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`;
const toTime = (date: Date): string => `${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}`;
const toClock = (date: Date): string => `${date.getHours()}:${twoDigits(date.getMinutes())}`;
const toMonthDay = (date: Date): string => `${date.getMonth() + 1}/${date.getDate()}`;

const startOf = ({ since }: PostPeriod): Date => new Date(since * 1000);
/** 終わりの時刻。期間に入る最後の 1 秒の、次。 */
const endOf = ({ until }: PostPeriod): Date => new Date((until + 1) * 1000);

// ========== 作る・ずらす ==========

/** 入力欄の値から期間を作る。終わりが始まりと同じか、それより早い時は、翌日の時刻とみなす。 */
export const periodOf = ({ day, from, to }: PeriodFields): PostPeriod => {
  const start = new Date(`${day}T${from || MIDNIGHT}`);
  const end = new Date(`${day}T${to || MIDNIGHT}`);
  if (end <= start) end.setDate(end.getDate() + 1);
  return { since: toSeconds(start), until: toSeconds(end) - 1 };
};

/** 期間を、入力欄の値に戻す。 */
export const fieldsOf = (period: PostPeriod): PeriodFields => {
  const time = (date: Date) => (toTime(date) === MIDNIGHT ? '' : toTime(date));
  return { day: toDay(startOf(period)), from: time(startOf(period)), to: time(endOf(period)) };
};

/** 同じ長さのまま、すぐ前（-1）・すぐ次（1）へずらす。 */
export const shiftPeriod = ({ since, until }: PostPeriod, step: -1 | 1): PostPeriod => {
  const length = until - since + 1;
  return { since: since + step * length, until: until + step * length };
};

// ========== 見られる範囲 ==========

export type PeriodProblem = 'future' | 'tooOld';

/** 見られない期間なら、その理由。一部でも見られるなら null。 */
export const periodProblem = ({ since, until }: PostPeriod, now: number): PeriodProblem | null => {
  if (since * 1000 > now) return 'future';
  return until * 1000 < now - PAST.DAYS * DAY_MS ? 'tooOld' : null;
};

/** 選べる日。今日から、さかのぼれる限りまで。 */
export const recentDays = (now: number): string[] =>
  Array.from({ length: PAST.DAYS + 1 }, (_, ago) => {
    const date = new Date(now);
    date.setDate(date.getDate() - ago);
    return toDay(date);
  });

/** 保存した値や URL の値を読み直す。壊れている時と、もうさかのぼれない時は無し（最新に戻る）。 */
export const parsePeriod = (value: unknown, now: number): PostPeriod | undefined => {
  const { since, until } = (value ?? {}) as Record<string, unknown>;
  const period = { since: Number(since), until: Number(until) };
  const isValid = Number.isSafeInteger(period.since) && Number.isSafeInteger(period.until) && period.since <= period.until;
  return isValid && !periodProblem(period, now) ? period : undefined;
};

// ========== 見せ方 ==========

const formatDate = (date: Date, language: Language): string =>
  new Intl.DateTimeFormat(language, { month: 'numeric', day: 'numeric', weekday: 'short' }).format(date);

export const formatDay = (day: string, language: Language): string => formatDate(new Date(`${day}T${MIDNIGHT}`), language);

/** 例: 12/20(日) 21:00〜22:00。日をまたぐ時は、終わりにも日付を付ける。 */
export const formatPeriod = (period: PostPeriod, language: Language): string => {
  const [start, end, last] = [startOf(period), endOf(period), new Date(period.until * 1000)];
  const endClock = toTime(end) === MIDNIGHT ? '24:00' : toClock(end);
  const endDay = toDay(start) === toDay(last) ? '' : `${toMonthDay(last)} `;
  return `${formatDate(start, language)} ${toClock(start)}${language === 'ja' ? '〜' : ' – '}${endDay}${endClock}`;
};

/** 例: 12/20 21:34:05 */
export const formatPostTime = (ms: number): string => {
  const date = new Date(ms);
  return `${toMonthDay(date)} ${toClock(date)}:${twoDigits(date.getSeconds())}`;
};
