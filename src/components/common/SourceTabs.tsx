// src/components/common/SourceTabs.tsx
// 検索結果の取得元（Yahoo! / X / 両方）の切り替え

import type { TranslationKey } from '../../i18n/translations';
import type { SourceMode } from '../../types/index';

interface SourceTabsProps {
  t: (key: TranslationKey) => string;
  value: SourceMode;
  onChange: (value: SourceMode) => void;
}

export const SourceTabs = ({ t, value, onChange }: SourceTabsProps) => {
  const options: { value: SourceMode; label: string }[] = [
    { value: 'yahoo', label: 'Yahoo!' },
    { value: 'x', label: 'X' },
    { value: 'both', label: t('sourceBoth') },
  ];

  return (
    <div role="group" aria-label={t('source')} className="inline-flex flex-shrink-0 rounded-full border border-[var(--border-color)] p-0.5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`px-2.5 py-0.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${
            option.value === value ? 'bg-[var(--theme-color)] text-white' : 'text-gray-400 hover:text-white'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
};
