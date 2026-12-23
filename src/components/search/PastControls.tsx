// src/components/search/PastControls.tsx
// 更新情報バーの左側。過去のポストを見る日時を決める小窓と、見ている間の操作（前・次の時間帯へ移る、最新に戻る）

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { PAST } from '../../constants/index';
import type { Language, TranslationKey } from '../../i18n/translations';
import { loggedDays } from '../../lib/postLog';
import type { PostPeriod } from '../../types/index';
import { fieldsOf, formatDay, formatPeriod, periodOf, periodProblem, reachOf, recentDays, shiftPeriod, type PeriodFields, type PeriodProblem } from '../../utils/period';

interface PeriodFormProps {
  t: (key: TranslationKey) => string;
  language: Language;
  /** いま見ている期間。最新を見ている時は無い。 */
  period?: PostPeriod;
  now: number;
  savedDays: string[];
  onSubmit: (period: PostPeriod) => void;
}

const FIELD = 'bg-[#202327] border border-gray-600 text-white rounded-lg px-2 py-1.5 [color-scheme:dark] focus:outline-none focus:border-[var(--theme-color)]';

const PeriodForm = ({ t, language, period, now, savedDays, onSubmit }: PeriodFormProps) => {
  const [problem, setProblem] = useState<PeriodProblem | null>(null);
  const days = recentDays(now);
  const { day, from, to }: PeriodFields = period ? fieldsOf(period) : { day: days[0], from: '', to: '' };
  // 前の時間帯へ移っていくと、選べる一番古い日の前の晩から始まることがあるので、いま見ている日も入れる
  const olderDays = [...new Set([...savedDays, day])].filter((value) => !days.includes(value)).sort().reverse();
  const relativeDays = [t('today'), t('yesterday')];
  const fillDays = (key: TranslationKey) => t(key).replace('{n}', String(PAST.DAYS));
  const dayOption = (value: string, relative = '') => (
    <option key={value} value={value}>{`${relative} ${formatDay(value, language, now)}`.trim()}</option>
  );

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const next = periodOf(Object.fromEntries(new FormData(e.currentTarget)) as unknown as PeriodFields);
    const nextProblem = periodProblem(next, Date.now(), savedDays.at(-1));
    setProblem(nextProblem);
    if (!nextProblem) onSubmit(next);
  };

  return (
    <form onSubmit={submit} className="p-4 text-sm text-white">
      <label className="flex items-center gap-3">
        <span className="flex-shrink-0 w-10 text-xs text-gray-400">{t('pastDay')}</span>
        <select name="day" defaultValue={day} autoFocus className={`flex-1 min-w-0 ${FIELD}`}>
          {days.map((value, ago) => dayOption(value, relativeDays[ago]))}
          {olderDays.length > 0 && <optgroup label={fillDays('savedDays')}>{olderDays.map((value) => dayOption(value))}</optgroup>}
        </select>
      </label>
      <div className="flex items-center gap-3 mt-3">
        <span className="flex-shrink-0 w-10 text-xs text-gray-400">{t('pastTime')}</span>
        <div className="flex-1 min-w-0 flex items-center gap-2">
          <input type="time" name="from" defaultValue={from} aria-label={t('pastFrom')} className={`flex-1 min-w-0 ${FIELD}`} />
          <span className="text-gray-400">{t('pastRange')}</span>
          <input type="time" name="to" defaultValue={to} aria-label={t('pastTo')} className={`flex-1 min-w-0 ${FIELD}`} />
        </div>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-gray-400">{fillDays('pastNote')}</p>
      {problem && (
        <p role="alert" className="mt-2 text-xs text-red-400">
          {fillDays(problem === 'future' ? 'pastFuture' : 'pastTooOld')}
        </p>
      )}
      <button type="submit" className="mt-3 w-full py-2 rounded-full bg-[var(--theme-color)] text-white font-bold hover:brightness-90 transition-all">{t('showPast')}</button>
    </form>
  );
};

/** Yahoo! ではもう見られない日のうち、この語のポストを保存してある日。新しい順。 */
const useSavedDays = (keyword: string, now: number, isNeeded: boolean): string[] => {
  const [days, setDays] = useState<string[]>([]);
  useEffect(() => {
    if (!isNeeded) return;
    let isCurrent = true;
    loggedDays(keyword, reachOf(now)).then(
      (next) => { if (isCurrent) setDays(next); },
      (error) => console.error('Failed to read saved days:', error),
    );
    return () => { isCurrent = false; };
  }, [keyword, now, isNeeded]);
  return days;
};

interface PastControlsProps {
  t: (key: TranslationKey) => string;
  language: Language;
  keyword: string;
  period?: PostPeriod;
  /** 期間を渡さなければ、最新に戻る。 */
  onChange: (period?: PostPeriod) => void;
}

export const PastControls = ({ t, language, keyword, period, onChange }: PastControlsProps) => {
  const [isOpen, setIsOpen] = useState(false);
  // 選べる日と、前・次へ移れるかを決める時刻
  const [now, setNow] = useState(() => Date.now());
  const savedDays = useSavedDays(keyword, now, isOpen || period !== undefined);
  const rootRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const closeByOutside = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setIsOpen(false);
    };
    document.addEventListener('mousedown', closeByOutside);
    return () => document.removeEventListener('mousedown', closeByOutside);
  }, [isOpen]);

  // 見ている期間が変わったら、時刻を読み直す。期間の終わりがまだ来ていなければ、来た時に（そこから、次へ移れるようになる）
  useEffect(() => {
    if (!period) return;
    const end = (period.until + 1) * 1000;
    const timer = window.setTimeout(() => setNow(Math.max(end, Date.now())), Math.max(0, end - Date.now()));
    return () => window.clearTimeout(timer);
  }, [period]);

  const toggle = () => {
    setNow(Date.now());
    setIsOpen(!isOpen);
  };
  const close = () => {
    setIsOpen(false);
    openerRef.current?.focus();
  };
  const show = (next?: PostPeriod) => {
    close();
    onChange(next);
  };

  /** 同じ長さのまま、前・次の時間帯へ移るボタン。 */
  const shiftButton = (step: -1 | 1) => {
    if (!period) return null;
    const next = shiftPeriod(period, step);
    const label = t(step < 0 ? 'earlierPeriod' : 'laterPeriod');
    return (
      <button
        type="button" onClick={() => onChange(next)} disabled={periodProblem(next, now, savedDays.at(-1)) !== null} title={label} aria-label={label}
        className="flex-shrink-0 p-1.5 rounded-full hover:text-white hover:bg-[var(--bg-color)] transition-colors disabled:opacity-30 disabled:pointer-events-none"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d={step < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} /></svg>
      </button>
    );
  };

  return (
    // -my-1: ボタンの高さで、バーを太らせない
    <div ref={rootRef} onKeyDown={(e) => { if (isOpen && e.key === 'Escape') close(); }} className="-ml-2 -my-1 min-w-0 flex items-center">
      {shiftButton(-1)}
      <button
        ref={openerRef} type="button" onClick={toggle} aria-expanded={isOpen} aria-haspopup="dialog" title={t('pastHint')}
        className={`min-w-0 flex items-center gap-1.5 py-1 rounded-full hover:text-white transition-colors ${period ? 'px-0.5 font-bold text-[var(--theme-color)]' : 'px-2 hover:bg-[var(--bg-color)]'}`}
      >
        {!period && (
          <svg className="flex-shrink-0" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l4 2" /></svg>
        )}
        {/* 入りきらない時は、「〜」の後ろで 2 行にする（日付と時刻の間では折り返さない）。行の高さは、2 行でも変わらない */}
        <span className="leading-[14px]">{period ? formatPeriod(period, language).replace(/ (?=\d+:)/g, '\u00a0') : t('pastPosts')}</span>
        {/* 日時を押すと変えられることを示す */}
        {period && <svg className="flex-shrink-0" width="8" height="8" viewBox="0 0 8 8" fill="currentColor" aria-hidden="true"><path d="M0 2h8L4 7z" /></svg>}
      </button>
      {shiftButton(1)}
      {period && (
        <button type="button" onClick={() => show()} title={t('backToLatestHint')} className="flex-shrink-0 ml-1 px-2 py-0.5 rounded-full border border-[var(--border-color)] text-white hover:bg-[var(--bg-color)] transition-colors">
          {t('backToLatest')}
        </button>
      )}

      {isOpen && (
        <div role="dialog" aria-label={t('pastPosts')} className="absolute top-full left-2 right-2 mt-1 max-w-sm bg-black border border-[var(--border-color)] rounded-xl shadow-2xl z-50">
          <PeriodForm t={t} language={language} period={period} now={now} savedDays={savedDays} onSubmit={show} />
        </div>
      )}
    </div>
  );
};
