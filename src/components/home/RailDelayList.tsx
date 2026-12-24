// src/components/home/RailDelayList.tsx
// 電車の遅延（地域ごとの路線）。路線を押すと、その路線についてのポストを検索する

import { RAIL_INFO_URL } from '../../constants/index';
import type { TranslationKey } from '../../i18n/translations';
import type { RailArea } from '../../types/index';
import { LoadFailed } from '../common/Notice';
import { RailDelaySkeleton } from '../common/Skeleton';

interface RailDelayListProps {
  t: (key: TranslationKey) => string;
  /** 取れていない間と、読み取れなかった時は無い。 */
  areas?: RailArea[];
  isLoading: boolean;
  onLineClick: (line: string) => void;
  onRetry: () => void;
}

export const RailDelayList = ({ t, areas, isLoading, onLineClick, onRetry }: RailDelayListProps) => {
  if (!areas) return isLoading ? <RailDelaySkeleton label={t('loading')} /> : <LoadFailed t={t} onRetry={onRetry} />;
  const delayed = areas.filter(({ lines }) => lines.length > 0);
  const others = areas.filter(({ lines }) => lines.length === 0).map(({ area }) => area);

  return (
    <div>
      {delayed.map(({ area, lines }) => (
        <section key={area}>
          <h3 className="px-4 pt-4 pb-1.5 text-xs font-bold text-gray-400 border-b border-[var(--border-color)]">{area}</h3>
          {lines.map((line, i) => (
            <button
              key={`${i} ${line}`}
              type="button"
              onClick={() => onLineClick(line)}
              title={t('railSearch')}
              className="w-full flex items-center gap-3 px-4 py-3 text-left border-b border-[var(--border-color)] hover:bg-[var(--card-bg-color)] transition-colors"
            >
              <span className="flex-1 min-w-0 text-[1em] font-bold text-white leading-snug">{line}</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-shrink-0 text-gray-500">
                <circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" />
              </svg>
            </button>
          ))}
        </section>
      ))}

      <div className="px-4 py-5 space-y-3 text-xs text-gray-400 leading-relaxed">
        {delayed.length === 0 ? (
          <p className="py-10 text-center text-sm">{t('railNoDelays')}</p>
        ) : (
          <>
            {others.length > 0 && <p>{t('railNoDelaysIn').replace('{areas}', others.join('・'))}</p>}
            <p>{t('railSearch')}</p>
          </>
        )}
        <p>{t('railNote')}</p>
        <a href={RAIL_INFO_URL} target="_blank" rel="noopener noreferrer" className="inline-block font-bold text-[var(--theme-color)] hover:underline">
          {t('railInfo')}
        </a>
      </div>
    </div>
  );
};
