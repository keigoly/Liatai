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
export const toClock = (date: Date): string => `${date.getHours()}:${twoDigits(date.getMinutes())}`;
const toMonthDay = (date: Date): string => `${date.getMonth() + 1}/${date.getDate()}`;

const startOf = ({ since }: PostPeriod): Date => new Date(since * 1000);
/** 終わりの時刻。期間に入る最後の 1 秒の、次。 */
const endOf = ({ until }: PostPeriod): Date => new Date((until + 1) * 1000);

const dateOf = (day: string): Date => new Date(`${day}T${MIDNIGHT}`);

/** その時刻の日付（'YYYY-MM-DD'）。 */
export const dayOf = (ms: number): string => toDay(new Date(ms));

/** 次の日の始まり（ミリ秒）。 */
export const dayAfter = (day: string): number => {
  const date = dateOf(day);
  date.setDate(date.getDate() + 1);
  return date.getTime();
};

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

/** Yahoo! でさかのぼれる、一番古い時刻（ミリ秒）。これより前は、このデバイスに保存したポストだけになる。 */
export const reachOf = (now: number): number => now - PAST.DAYS * DAY_MS;

/** 期間の全部が、Yahoo! ではもう見られないか。 */
export const isBeyondReach = ({ until }: PostPeriod, now: number): boolean => until * 1000 < reachOf(now);

/** 見られない期間なら、その理由。一部でも見られるなら null。savedDay は、保存したポストがある一番古い日。 */
export const periodProblem = (period: PostPeriod, now: number, savedDay?: string): PeriodProblem | null => {
  if (period.since * 1000 > now) return 'future';
  const isSaved = savedDay !== undefined && period.until * 1000 >= dateOf(savedDay).getTime();
  return isBeyondReach(period, now) && !isSaved ? 'tooOld' : null;
};

/** Yahoo! で見られる日。今日から、さかのぼれる限りまで。 */
export const recentDays = (now: number): string[] =>
  Array.from({ length: PAST.DAYS + 1 }, (_, ago) => {
    const date = new Date(now);
    date.setDate(date.getDate() - ago);
    return toDay(date);
  });

/** 保存した値や URL の値を読み直す。壊れている時と、まだ来ていない時は無し（最新に戻る）。 */
export const parsePeriod = (value: unknown, now: number): PostPeriod | undefined => {
  const { since, until } = (value ?? {}) as Record<string, unknown>;
  const period = { since: Number(since), until: Number(until) };
  const isValid = Number.isSafeInteger(period.since) && Number.isSafeInteger(period.until) && period.since > 0 && period.since <= period.until;
  return isValid && period.since * 1000 <= now ? period : undefined;
};

// ========== 見せ方 ==========

/** 保存したポストは何年も前のことがあるので、去年より前の日には年を付ける。Yahoo! で見られる日には付けない（1 月に、先月の日を見る時）。 */
const needsYear = (date: Date, now: number): boolean =>
  date.getFullYear() < new Date(now).getFullYear() && date.getTime() < reachOf(now);

/** 例: 12/20(日)。年を付ける時は、曜日を外す（両方付けると、細い画面で時刻が切れる）。 */
const formatDate = (date: Date, language: Language, now: number, hasWeekday = true): string => {
  const extra: Intl.DateTimeFormatOptions = needsYear(date, now) ? { year: 'numeric' } : hasWeekday ? { weekday: 'short' } : {};
  return new Intl.DateTimeFormat(language, { month: 'numeric', day: 'numeric', ...extra }).format(date);
};

export const formatDay = (day: string, language: Language, now = Date.now()): string => formatDate(dateOf(day), language, now);

/** 例: 12/20(日) 21:00〜22:00。日をまたぐ時は、曜日の代わりに、終わりにも日付を付ける: 12/20 23:30〜12/21 0:30 */
export const formatPeriod = (period: PostPeriod, language: Language, now = Date.now()): string => {
  const [start, end, last] = [startOf(period), endOf(period), new Date(period.until * 1000)];
  const endClock = toTime(end) === MIDNIGHT ? '24:00' : toClock(end);
  const isOneDay = toDay(start) === toDay(last);
  const endDay = isOneDay ? '' : `${toMonthDay(last)} `;
  return `${formatDate(start, language, now, isOneDay)} ${toClock(start)}${language === 'ja' ? '〜' : ' – '}${endDay}${endClock}`;
};

/** 例: 12/20 21:34:05 */
export const formatPostTime = (ms: number, now = Date.now()): string => {
  const date = new Date(ms);
  const year = needsYear(date, now) ? `${date.getFullYear()}/` : '';
  return `${year}${toMonthDay(date)} ${toClock(date)}:${twoDigits(date.getSeconds())}`;
};
