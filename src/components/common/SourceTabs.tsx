// src/components/common/SourceTabs.tsx
// 取得元（Yahoo! / X / 両方）の切り替え

import type { TranslationKey } from '../../i18n/translations';
import type { SourceMode, TrendSource } from '../../types/index';

interface TabsProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}

const Tabs = <T extends string>({ label, value, options, onChange }: TabsProps<T>) => (
  <div role="group" aria-label={label} className="inline-flex flex-shrink-0 rounded-full border border-[var(--border-color)] p-0.5">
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

interface SourceTabsProps<T> {
  t: (key: TranslationKey) => string;
  value: T;
  onChange: (value: T) => void;
}

export const SearchSourceTabs = ({ t, value, onChange }: SourceTabsProps<SourceMode>) => (
  <Tabs
    label={t('source')}
    value={value}
    options={[
      { value: 'yahoo', label: 'Yahoo!' },
      { value: 'x', label: 'X' },
      { value: 'both', label: t('sourceBoth') },
    ]}
    onChange={onChange}
  />
);

export const TrendSourceTabs = ({ t, value, onChange }: SourceTabsProps<TrendSource>) => (
  <Tabs
    label={t('source')}
    value={value}
    options={[
      { value: 'yahoo', label: 'Yahoo!' },
      { value: 'x', label: 'X' },
    ]}
    onChange={onChange}
  />
);
