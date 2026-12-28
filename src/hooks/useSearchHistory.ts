// src/hooks/useSearchHistory.ts
// 検索履歴管理フック

import { useSyncedStorage } from './useSyncedStorage';
import { STORAGE_KEYS, DEFAULTS } from '../constants/index';
import type { TranslationKey } from '../i18n/translations';

export interface SearchHistoryState {
    searchHistory: string[];
    addToHistory: (keyword: string) => void;
    removeFromHistory: (keyword: string) => void;
    clearAllHistory: () => void;
}

/**
 * 検索履歴を管理するフック
 */
export function useSearchHistory(t: (key: TranslationKey) => string): SearchHistoryState {
    const [searchHistory, setSearchHistory] = useSyncedStorage<string[]>(
        STORAGE_KEYS.SEARCH_HISTORY,
        DEFAULTS.SEARCH_HISTORY
    );

    const addToHistory = (keyword: string) => {
        if (!keyword.trim()) return;
        setSearchHistory(prev => {
            const newHistory = [keyword, ...prev.filter(w => w !== keyword)];
            return newHistory.slice(0, DEFAULTS.MAX_HISTORY);
        });
    };

    const removeFromHistory = (keyword: string) => {
        setSearchHistory(prev => prev.filter(w => w !== keyword));
    };

    const clearAllHistory = () => {
        if (window.confirm(t('confirmClearHistory'))) {
            setSearchHistory([]);
        }
    };

    return {
        searchHistory,
        addToHistory,
        removeFromHistory,
        clearAllHistory,
    };
}
