// 過去のポストを見る期間（作る・ずらす・見せ方・読み直し）のテスト。時刻はどの時差でも同じ結果になるように、その場所の時計で書く
import test from 'node:test';
import assert from 'node:assert/strict';
import { dayAfter, dayOf, fieldsOf, formatDay, formatPeriod, formatPostTime, isBeyondReach, parsePeriod, periodOf, periodProblem, recentDays, shiftPeriod } from '../src/utils/period.ts';

const at = (day: number, hour = 0, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();
const seconds = (ms: number) => ms / 1000;
/** 始まりから、終わりの 1 秒前まで */
const period = (start: number, end: number) => ({ since: seconds(start), until: seconds(end) - 1 });
const NOW = at(23, 22, 7);

test('日付と時刻から期間を作る。終わりの時刻ちょうどの投稿は含まない（続きの期間と重ならないように）', () => {
  assert.deepEqual(periodOf({ day: '2026-12-20', from: '21:00', to: '22:00' }), period(at(20, 21), at(20, 22)));
});

test('時刻を空けると、その日の始まり・終わりまで。両方空ければ 1 日分', () => {
  assert.deepEqual(periodOf({ day: '2026-12-20', from: '', to: '' }), period(at(20), at(21)));
  assert.deepEqual(periodOf({ day: '2026-12-20', from: '21:30', to: '' }), period(at(20, 21, 30), at(21)));
  assert.deepEqual(periodOf({ day: '2026-12-20', from: '', to: '9:05'.padStart(5, '0') }), period(at(20), at(20, 9, 5)));
});

test('終わりが始まりより早ければ、翌日の時刻とみなす', () => {
  assert.deepEqual(periodOf({ day: '2026-12-20', from: '23:30', to: '00:30' }), period(at(20, 23, 30), at(21, 0, 30)));
  assert.deepEqual(periodOf({ day: '2026-12-31', from: '23:00', to: '01:00' }), period(at(31, 23), at(32, 1)));
  assert.deepEqual(periodOf({ day: '2026-12-20', from: '21:00', to: '21:00' }), period(at(20, 21), at(21, 21)));
});

test('期間から入力欄の値に戻すと、作り直しても同じ期間になる', () => {
  for (const fields of [
    { day: '2026-12-20', from: '21:00', to: '22:00' },
    { day: '2026-12-20', from: '', to: '' },
    { day: '2026-12-20', from: '23:30', to: '00:30' },
    { day: '2026-12-05', from: '', to: '06:00' },
    { day: '2026-12-05', from: '18:00', to: '' },
  ]) assert.deepEqual(fieldsOf(periodOf(fields)), fields);
});

test('前・次へは、同じ長さだけ、すき間も重なりも無くずらす', () => {
  const hour = period(at(20, 21), at(20, 22));
  assert.deepEqual(shiftPeriod(hour, -1), period(at(20, 20), at(20, 21)));
  assert.deepEqual(shiftPeriod(hour, 1), period(at(20, 22), at(20, 23)));
  assert.deepEqual(shiftPeriod(period(at(20), at(21)), -1), period(at(19), at(20)));
  assert.equal(shiftPeriod(hour, -1).until + 1, hour.since);
});

test('まだ来ていない期間と、30 日より前の期間は見られない。一部でも掛かっていれば見られる', () => {
  assert.equal(periodProblem(period(at(23, 22, 8), at(23, 23)), NOW), 'future');
  assert.equal(periodProblem(period(at(23), at(24)), NOW), null);
  assert.equal(periodProblem(period(at(23 - 30, 21), at(23 - 30, 22)), NOW), 'tooOld');
  assert.equal(periodProblem(period(at(23 - 30), at(24 - 30)), NOW), null);
});

test('30 日より前でも、保存したポストがある一番古い日までは見られる', () => {
  const [day41, day40, day39] = [41, 40, 39].map((ago) => period(at(23 - ago), at(24 - ago)));
  const saved = dayOf(at(23 - 40));
  assert.deepEqual([day41, day40, day39].map((p) => periodProblem(p, NOW, saved)), ['tooOld', null, null]);
  assert.equal(periodProblem(day39, NOW), 'tooOld');
  // 保存した日が新しくても、Yahoo! で見られる範囲は狭まらない
  assert.equal(periodProblem(period(at(23 - 30), at(24 - 30)), NOW, dayOf(at(23))), null);
  assert.equal(periodProblem(period(at(24), at(25)), NOW, saved), 'future');
});

test('Yahoo! から出すのは、一部でも 30 日以内に掛かっている期間だけ', () => {
  assert.equal(isBeyondReach(period(at(23 - 30), at(24 - 30)), NOW), false);
  assert.equal(isBeyondReach(period(at(23 - 30, 21), at(23 - 30, 22)), NOW), true);
});

test('次の日の始まり。月をまたいでも合う', () => {
  assert.equal(dayAfter(dayOf(at(20, 23, 59))), at(21));
  assert.equal(dayAfter('2026-12-31'), new Date(2027, 0, 1).getTime());
});

test('去年より前の日には、曜日の代わりに年を付ける。Yahoo! で見られる先月の日には付けない', () => {
  const [old, january] = [new Date(2025, 11, 20, 21, 34, 5).getTime(), new Date(2027, 0, 5, 12).getTime()];
  assert.equal(formatDay('2025-12-20', 'ja', NOW), '2025/12/20');
  assert.equal(formatPeriod(period(old - 5000, old + 55000), 'ja', NOW), '2025/12/20 21:34〜21:35');
  assert.equal(formatPostTime(old, NOW), '2025/12/20 21:34:05');
  assert.equal(formatDay('2026-12-20', 'ja', january), '12/20(日)');
  assert.equal(formatDay('2026-02-20', 'ja', NOW), '2/20(金)');
});

test('見せ方。0:00 に終わる時はその日の 24:00 とし、日をまたぐ時だけ終わりの日付も出す', () => {
  assert.equal(formatPeriod(period(at(20, 21), at(20, 22, 5)), 'ja'), '12/20(日) 21:00〜22:05');
  assert.equal(formatPeriod(period(at(20), at(21)), 'ja'), '12/20(日) 0:00〜24:00');
  assert.equal(formatPeriod(period(at(20, 23, 30), at(21, 0, 30)), 'ja'), '12/20 23:30〜12/21 0:30');
  assert.equal(formatPeriod(period(at(20, 21), at(20, 22)), 'en'), 'Sun, 12/20 21:00 – 22:00');
});

test('投稿の時刻は、日付と秒まで出す', () => {
  assert.equal(formatPostTime(at(20, 9, 5) + 7000), '12/20 9:05:07');
});

test('選べる日は、今日から 30 日前まで。新しい順', () => {
  const days = recentDays(NOW);
  assert.deepEqual([days.length, days[0], days[1], days.at(-1)], [31, '2026-12-23', '2026-12-22', '2026-11-23']);
  assert.equal(formatDay('2026-12-20', 'ja'), '12/20(日)');
  assert.equal(formatDay('2026-12-20', 'en'), 'Sun, 12/20');
});

test('保存した値や URL の値の読み直し。壊れた値と、まだ来ていない期間は無し（最新に戻る）', () => {
  const saved = period(at(20, 21), at(20, 22));
  assert.deepEqual(parsePeriod({ ...saved, other: 1 }, NOW), saved);
  assert.deepEqual(parsePeriod({ since: String(saved.since), until: String(saved.until) }, NOW), saved);
  assert.deepEqual(parsePeriod(saved, NOW + 400 * 86400000), saved);
  assert.equal(parsePeriod(saved, at(19)), undefined);
  for (const broken of [undefined, null, 'abc', 1, [], {}, { since: saved.since }, { since: null, until: null }, { since: 'x', until: saved.until }, { since: saved.until, until: saved.since }, { since: saved.since + 0.5, until: saved.until }]) {
    assert.equal(parsePeriod(broken, NOW), undefined);
  }
});
