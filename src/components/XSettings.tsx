// src/components/XSettings.tsx
// 設定の「X の API」の中身（鍵の保存・自動更新の間隔・費用と鍵の扱いの説明）

import { useId, useState, type FormEvent } from 'react';
import type { XAccess } from '../hooks/useXAccess';
import type { TranslationKey } from '../i18n/translations';
import { X_API, X_INTERVAL_OPTIONS } from '../constants/index';

interface XSettingsProps {
  t: (key: TranslationKey) => string;
  access: XAccess;
  refreshInterval: number;
  setRefreshInterval: (value: number) => void;
}

const linkClass = 'text-[var(--theme-color)] font-bold hover:underline';
const buttonClass = 'px-4 py-2 text-sm font-bold text-white rounded-lg transition-all disabled:opacity-40';

export const XSettings = ({ t, access, refreshInterval, setRefreshInterval }: XSettingsProps) => {
  const groupId = useId(); // 設定を並べて開いても、選択肢が画面ごとに分かれるようにする
  const [input, setInput] = useState('');
  const [isInvalid, setIsInvalid] = useState(false);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const result = await access.saveKey(input);
    setIsInvalid(result === 'invalid');
    if (result !== 'invalid') setInput('');
  };

  const intervalLabel = (ms: number) => (ms === 0 ? t('xIntervalOff') : t('everyMinutes').replace('{n}', String(ms / 60000)));

  return (
    <div className="p-3 space-y-4 text-xs text-gray-400 leading-relaxed">
      {access.hasKey ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between p-3 bg-[var(--card-bg-color)] rounded-lg border border-[var(--border-color)]">
            <span className="text-sm font-bold text-white">{t('xKeySaved')}</span>
            <button onClick={access.removeKey} className={`${buttonClass} border border-[var(--border-color)] hover:bg-[var(--bg-color)]`}>{t('xKeyDelete')}</button>
          </div>
          {access.missing === 'permission' && (
            <div className="flex items-center justify-between gap-3 px-1">
              <span role="alert">{t('xPermissionNeeded')}</span>
              <button onClick={() => void access.allow()} className={`${buttonClass} flex-shrink-0 bg-[var(--theme-color)] hover:brightness-110`}>{t('suggestPermissionAllow')}</button>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={(event) => void save(event)} className="space-y-3">
          <p>
            {t('xKeyDescription')}{' '}
            <a href={X_API.CONSOLE_URL} target="_blank" rel="noopener noreferrer" className={linkClass}>{t('xConsole')}</a>
          </p>
          <div className="flex gap-2">
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              aria-label="Bearer Token"
              aria-invalid={isInvalid}
              placeholder="Bearer Token"
              value={input}
              onChange={(event) => {
                setInput(event.target.value);
                setIsInvalid(false);
              }}
              className="flex-1 min-w-0 bg-[#202327] border border-gray-600 text-white text-sm rounded-lg py-2 px-3 focus:outline-none focus:border-[var(--theme-color)]"
            />
            <button type="submit" disabled={!input.trim()} className={`${buttonClass} bg-[var(--theme-color)] hover:brightness-110`}>{t('save')}</button>
          </div>
          {isInvalid && <p role="alert" className="text-red-400">{t('xKeyInvalid')}</p>}
        </form>
      )}

      <p>{t('xKeyPrivacy')}</p>

      <fieldset>
        <legend className="mb-2 text-sm font-bold text-white">{t('xInterval')}</legend>
        <div className="space-y-2">
          {X_INTERVAL_OPTIONS.map((ms) => (
            <label key={ms} className="flex items-center gap-3 p-3 rounded-lg cursor-pointer border border-[var(--border-color)] hover:bg-[var(--card-bg-color)] transition-colors">
              <input type="radio" name={`${groupId}-xRefreshInterval`} value={ms} checked={refreshInterval === ms} onChange={() => setRefreshInterval(ms)} className="accent-[var(--theme-color)] w-4 h-4" />
              <span className="text-sm text-white">{intervalLabel(ms)}</span>
            </label>
          ))}
        </div>
        <p className="mt-3">{t('xIntervalNote')}</p>
      </fieldset>

      <p>
        {t('xCost')}{' '}
        <a href={X_API.PRICING_URL} target="_blank" rel="noopener noreferrer" className={linkClass}>{t('xPricing')}</a>
      </p>
    </div>
  );
};
