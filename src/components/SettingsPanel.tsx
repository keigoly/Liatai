// src/components/SettingsPanel.tsx
import React, { useState, useEffect, useId } from 'react';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import type { ThemeColor, BgMode, FontSize, NgSettings, NgWord, GraphPeriod, TrendTab, TrendTabItem } from '../types';
import { STORAGE_KEYS, SYNC_KEY_MAP, GRAPH_PERIOD_OPTIONS, BEST_POST_INTERVAL_OPTIONS, PAST, TREND_COUNT_OPTIONS } from '../constants/index';
import type { Language, TranslationKey } from '../i18n/translations';
import { useAuthContext } from '../contexts/AuthContext';
import { forgetBases, getTombstones, markErased, markImported } from '../services/syncService';
import { renewDeletedIds } from '../utils/tombstones';
import { clearLog } from '../lib/postLog';
import { canStayOnTop } from '../utils/newWindow';
import { moveTrendTab } from '../utils/trendTabs';
import { SavedPosts } from './SavedPosts';

/** label は、読み上げ用の名前。 */
const RegExpSwitch: React.FC<{ checked: boolean; onChange: (checked: boolean) => void; label?: string }> = ({ checked, onChange, label }) => {
  return (
    <label className="relative inline-flex items-center cursor-pointer">
      <input type="checkbox" aria-label={label} className="sr-only peer" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <div className={`w-11 h-6 rounded-full peer transition-colors duration-200 ease-in-out ${checked ? 'bg-[var(--theme-color)]' : 'bg-gray-600'}`}></div>
      <div className={`absolute left-[2px] top-[2px] bg-white w-5 h-5 rounded-full transition-transform duration-200 ease-in-out ${checked ? 'translate-x-full border-white' : ''}`}></div>
    </label>
  );
};

/** 新しく増えた項目の印。題の長さに関わらず、行の右端にそろえる。 */
const NewBadge = () => (
  <span className="flex-shrink-0 bg-red-500 text-white text-[0.6rem] font-bold px-1.5 py-0.5 rounded animate-pulse">NEW</span>
);

interface AccordionProps {
  title: string;
  currentValueLabel?: string;
  currentLabelText?: string;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
  isNew?: boolean; // ★追加: NEWバッジ用
}

const SettingsAccordion: React.FC<AccordionProps> = ({ title, currentValueLabel, currentLabelText = '現在', isOpen, onToggle, children, isNew }) => {
  const [animationParent] = useAutoAnimate({ duration: 300, easing: 'ease-in-out' });
  return (
    <div ref={animationParent} className="border border-[var(--border-color)] rounded-lg overflow-hidden bg-[var(--card-bg-color)] transition-colors">
      <button onClick={onToggle} aria-expanded={isOpen} className="w-full flex items-center gap-1.5 p-3 text-left hover:brightness-110 transition-all z-10 relative bg-[var(--card-bg-color)]">
        <div className="flex-1 min-w-0">
          {/* 幅が狭くて 2 行になる時は、言葉の切れ目で、長さをそろえて折り返す（最後の 2 文字だけが次の行に残らないように） */}
          <div className="text-sm font-bold text-white text-balance [word-break:auto-phrase]">{title}</div>
          {currentValueLabel && <div className="text-xs text-gray-400 mt-0.5">{currentLabelText}: {currentValueLabel}</div>}
        </div>
        {isNew && <NewBadge />}
        <div className={`text-gray-400 transition-transform duration-300 ease-in-out ${isOpen ? 'rotate-180' : ''}`}>▼</div>
      </button>
      {isOpen && <div className="border-t border-[var(--border-color)] bg-[var(--bg-color)]">{children}</div>}
    </div>
  );
};

// ========== トレンドのタブ（オン・オフと並べ替え） ==========
const TrendTabSettings: React.FC<{
  t: (key: TranslationKey) => string;
  items: TrendTabItem[];
  onChange: (items: TrendTabItem[]) => void;
}> = ({ t, items, onChange }) => {
  const [dragged, setDragged] = useState<TrendTab | null>(null);
  const [listRef, setAnimated] = useAutoAnimate<HTMLUListElement>({ duration: 200, easing: 'ease-out' });

  // つかんでいる間は、入れ替わる動きを付けない（動いている途中の行がマウスの下に来て、また入れ替わるため）
  const drag = (tab: TrendTab | null) => {
    setDragged(tab);
    setAnimated(tab === null);
  };

  return (
    <div className="p-3">
      <p className="text-xs text-gray-400 leading-relaxed mb-3">{t('trendTabsNote')}</p>
      <ul
        ref={listRef}
        className="space-y-2"
        onDragOver={(e) => {
          if (!dragged) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
        }}
      >
        {items.map(({ tab, isOn }, index) => (
          <li
            key={tab}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = 'move';
              drag(tab);
            }}
            onDragEnter={() => {
              if (dragged && dragged !== tab) onChange(moveTrendTab(items, dragged, index));
            }}
            onDragEnd={() => drag(null)}
            className={`flex flex-wrap items-center gap-2 p-3 rounded-lg cursor-grab border border-[var(--border-color)] hover:bg-[var(--card-bg-color)] ${dragged === tab ? 'opacity-50' : ''}`}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="flex-shrink-0 text-gray-500"><path d="M4 8h16M4 16h16" /></svg>
            {/* 名前が入り切らない幅では、ボタンを次の行へ送る */}
            <span className={`flex-1 min-w-[7.5em] text-sm ${isOn ? 'text-white' : 'text-gray-500'}`}>{t(tab)}</span>
            <div className="ml-auto flex items-center gap-2">
              {([['moveUp', index - 1, 'm18 15-6-6-6 6'], ['moveDown', index + 1, 'm6 9 6 6 6-6']] as const).map(([label, to, path]) => (
                // disabled にすると、端まで動かした時に、キーボードで見ている場所が失われる
                <button
                  key={label}
                  type="button"
                  aria-label={t(label).replace('{name}', t(tab))}
                  aria-disabled={!items[to]}
                  onClick={() => onChange(moveTrendTab(items, tab, to))}
                  className={`flex-shrink-0 p-1 rounded transition-colors ${items[to] ? 'text-gray-400 hover:text-white hover:bg-gray-700' : 'text-gray-400 opacity-30 cursor-not-allowed'}`}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>
                </button>
              ))}
              <RegExpSwitch checked={isOn} label={t(tab)} onChange={(checked) => onChange(items.map((item) => (item.tab === tab ? { tab, isOn: checked } : item)))} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};

// ========== Googleアカウントセクション ==========
const GoogleAccountSection: React.FC<{ t: (key: TranslationKey) => string }> = ({ t }) => {
  const { user, isSignedIn, isLoading, error, signIn, signOut } = useAuthContext();

  return (
    <div className="border border-[var(--border-color)] rounded-lg overflow-hidden bg-[var(--card-bg-color)] transition-colors">
      <div className="p-3">
        <div className="flex items-center gap-1.5 mb-3">
          <span className="flex-1 text-sm font-bold text-white">{t('account')}</span>
          <NewBadge />
          {/* 下の欄の ▼ と同じ幅を空けて、NEW の位置をそろえる */}
          <span aria-hidden="true" className="invisible leading-none">▼</span>
        </div>

        {isSignedIn && user ? (
          <div className="space-y-3">
            {/* ユーザー情報 */}
            <div className="flex items-center gap-3">
              {user.photoURL ? (
                <img src={user.photoURL} alt="" className="w-9 h-9 rounded-full" referrerPolicy="no-referrer" />
              ) : (
                <div className="w-9 h-9 rounded-full bg-gray-600 flex items-center justify-center text-white text-sm">
                  {user.displayName?.[0] || user.email?.[0] || '?'}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <div className="text-white text-sm font-bold truncate">{user.displayName || 'User'}</div>
                <div className="text-gray-400 text-xs truncate">{user.email}</div>
              </div>
            </div>

            {/* 同期ステータス */}
            <div className="flex items-center gap-2 px-1">
              <div className="w-2 h-2 rounded-full bg-green-400"></div>
              <span className="text-gray-400 text-xs">{t('syncStatusIdle')}</span>
            </div>

            {/* サインアウトボタン */}
            <button
              onClick={signOut}
              className="w-full py-2 px-3 border border-[var(--border-color)] rounded-lg text-red-400 text-xs font-bold hover:bg-red-400/10 transition-colors"
            >
              {t('signOut')}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {/* 説明テキスト */}
            <p className="text-gray-400 text-xs leading-relaxed">{t('signInDescription')}</p>

            {/* Googleサインインボタン */}
            <button
              onClick={signIn}
              disabled={isLoading}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-[var(--bg-color)] border border-[var(--border-color)] hover:brightness-125 rounded-lg transition-colors disabled:opacity-50"
            >
              {isLoading ? (
                <div className="animate-spin h-4 w-4 border-2 border-gray-400 rounded-full border-t-transparent"></div>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                </svg>
              )}
              <span className="text-white font-bold text-sm">{t('signIn')}</span>
            </button>
          </div>
        )}

        {/* エラー表示 */}
        {error && (
          <div className="mt-2 p-2 bg-red-500/10 border border-red-500/30 rounded-lg">
            <p className="text-red-400 text-xs">{t('signInError')}: {error}</p>
          </div>
        )}

        {/* プライバシーノート */}
        <p className="text-gray-500 text-[10px] leading-relaxed mt-3">{t('privacyNotice')}</p>
      </div>
    </div>
  );
};

// ★追加: GitHubリリースの型定義
interface ReleaseData {
  tag_name: string;
  name: string;
  body: string;
  html_url: string;
  published_at: string;
}

interface SettingsPanelProps {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: TranslationKey) => string;
  /** 無い時は、「トレンドのタブ」の欄を出さない（他の画面に埋め込まれている時）。 */
  trendTabItems?: TrendTabItem[];
  setTrendTabItems: (items: TrendTabItem[]) => void;
  trendCount: number;
  setTrendCount: (val: number) => void;
  trendRefreshInterval: number;
  setTrendRefreshInterval: (val: number) => void;
  searchRefreshInterval: number;
  setSearchRefreshInterval: (val: number) => void;
  themeColor: ThemeColor;
  setThemeColor: (color: ThemeColor) => void;
  bgMode: BgMode;
  setBgMode: (mode: BgMode) => void;
  fontSize: FontSize;
  setFontSize: (size: FontSize) => void;
  ngSettings: NgSettings;
  setNgSettings: (settings: NgSettings) => void;
  graphDefaultPeriod: GraphPeriod;
  setGraphDefaultPeriod: (period: GraphPeriod) => void;
  bestPostInterval: number;
  setBestPostInterval: (val: number) => void;
  alwaysOnTop: boolean;
  setAlwaysOnTop: (val: boolean) => void;
  savePosts: boolean | null;
  setSavePosts: (val: boolean) => void;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  language, setLanguage, t,
  trendTabItems, setTrendTabItems,
  trendCount, setTrendCount,
  trendRefreshInterval, setTrendRefreshInterval, searchRefreshInterval, setSearchRefreshInterval,
  themeColor, setThemeColor, bgMode, setBgMode, fontSize, setFontSize,
  ngSettings, setNgSettings,
  graphDefaultPeriod, setGraphDefaultPeriod,
  bestPostInterval, setBestPostInterval,
  alwaysOnTop, setAlwaysOnTop,
  savePosts, setSavePosts
}) => {
  const groupId = useId(); // 設定を並べて開いても、選択肢が画面ごとに分かれるようにする
  const [isLanguageSettingOpen, setIsLanguageSettingOpen] = useState(false);
  const [isOnTopSettingOpen, setIsOnTopSettingOpen] = useState(false);
  const [isTrendTabsOpen, setIsTrendTabsOpen] = useState(false);
  const [isTrendCountOpen, setIsTrendCountOpen] = useState(false);
  const [isTrendSettingOpen, setIsTrendSettingOpen] = useState(false);
  const [isSearchSettingOpen, setIsSearchSettingOpen] = useState(false);
  const [isGraphPeriodOpen, setIsGraphPeriodOpen] = useState(false);
  const [isBestPostOpen, setIsBestPostOpen] = useState(false);
  const [isNgSettingOpen, setIsNgSettingOpen] = useState(false);
  const [isDesignSettingOpen, setIsDesignSettingOpen] = useState(false);
  const [isSavePostsOpen, setIsSavePostsOpen] = useState(false);
  const [isStorageSettingOpen, setIsStorageSettingOpen] = useState(false);
  const { isSignedIn } = useAuthContext();
  const [isOtherSettingOpen, setIsOtherSettingOpen] = useState(false);

  // ★追加: アップデート情報用のState
  const [isUpdateInfoOpen, setIsUpdateInfoOpen] = useState(false);
  const [releaseInfo, setReleaseInfo] = useState<ReleaseData | null>(null);
  const [isNewRelease, setIsNewRelease] = useState(false);

  const [parent] = useAutoAnimate({ duration: 300, easing: 'ease-in-out' });

  type NgEditMode = 'none' | 'comments' | 'userIds';
  const [ngEditMode, setNgEditMode] = useState<NgEditMode>('none');
  const [tempNgSettings, setTempNgSettings] = useState<NgSettings>(ngSettings);

  const [isClosing, setIsClosing] = useState(false);
  const [ngListRef] = useAutoAnimate({ duration: 300, easing: 'ease-in-out' });

  // ストレージ用のキー一覧（新しいキー名を使用）
  const ALL_STORAGE_KEYS = [
    STORAGE_KEYS.LANGUAGE,
    STORAGE_KEYS.AUTO_REFRESH,
    STORAGE_KEYS.TREND_TABS,
    STORAGE_KEYS.TREND_COUNT,
    STORAGE_KEYS.TREND_INTERVAL,
    STORAGE_KEYS.SEARCH_INTERVAL,
    STORAGE_KEYS.THEME_COLOR,
    STORAGE_KEYS.BG_MODE,
    STORAGE_KEYS.FONT_SIZE,
    STORAGE_KEYS.NG_SETTINGS,
    STORAGE_KEYS.REGISTERED_WORDS,
    STORAGE_KEYS.FOLDERS,
    STORAGE_KEYS.SEARCH_HISTORY,
    STORAGE_KEYS.REGISTERED_PANEL_TAB,
    STORAGE_KEYS.PANES,
    STORAGE_KEYS.ALWAYS_ON_TOP,
    STORAGE_KEYS.SAVE_POSTS,
  ];

  // ストレージ使用量を計算
  const getStorageSize = () => {
    let totalSize = 0;
    let settingsSize = 0;
    const settingsKeys = [
      STORAGE_KEYS.TREND_TABS,
      STORAGE_KEYS.TREND_COUNT,
      STORAGE_KEYS.TREND_INTERVAL,
      STORAGE_KEYS.SEARCH_INTERVAL,
      STORAGE_KEYS.THEME_COLOR,
      STORAGE_KEYS.BG_MODE,
      STORAGE_KEYS.FONT_SIZE,
      STORAGE_KEYS.NG_SETTINGS,
    ];

    for (const key of ALL_STORAGE_KEYS) {
      const value = localStorage.getItem(key);
      if (value) {
        const size = new Blob([value]).size;
        totalSize += size;
        if ((settingsKeys as string[]).includes(key)) settingsSize += size;
      }
    }
    return { total: totalSize, settings: settingsSize, other: totalSize - settingsSize };
  };

  const [storageSize, setStorageSize] = useState(getStorageSize());

  // ストレージサイズを更新
  const updateStorageSize = () => setStorageSize(getStorageSize());

  // 設定をエクスポート
  const exportSettings = () => {
    const data: Record<string, unknown> = {};
    for (const key of ALL_STORAGE_KEYS) {
      const value = localStorage.getItem(key);
      if (value) {
        try { data[key] = JSON.parse(value); } catch { data[key] = value; }
      }
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sidestream_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // 設定をインポート
  const importSettings = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        for (const [key, imported] of Object.entries(data)) {
          if ((ALL_STORAGE_KEYS as string[]).includes(key)) {
            markImported(key);
            const value = renewDeletedIds(imported, getTombstones(SYNC_KEY_MAP[key]?.doc));
            // 読む側（loadStorage）は JSON を期待する。登録タブの位置だけは、文字列のまま保存されている
            const isPlainText = key === STORAGE_KEYS.REGISTERED_PANEL_TAB;
            localStorage.setItem(key, isPlainText ? String(value) : JSON.stringify(value));
          }
        }
        alert('設定をインポートしました。ページを再読み込みしてください。');
        location.reload();
      } catch { alert('インポートに失敗しました。'); }
    };
    input.click();
  };

  // 設定をリセット（初期値に戻す）
  const resetSettings = () => {
    const others = isSignedIn ? '\n同じアカウントでサインインしている、ほかのデバイスの設定も初期値に戻ります。' : '';
    if (!confirm(`設定を初期値に戻しますか？\nトレンドのタブ、ランキングの表示数、トレンド間隔、検索間隔、テーマ、NG設定がリセットされます。${others}`)) return;
    const settingsKeysToReset = [
      STORAGE_KEYS.TREND_TABS,
      STORAGE_KEYS.TREND_COUNT,
      STORAGE_KEYS.TREND_INTERVAL,
      STORAGE_KEYS.SEARCH_INTERVAL,
      STORAGE_KEYS.THEME_COLOR,
      STORAGE_KEYS.BG_MODE,
      STORAGE_KEYS.FONT_SIZE,
      STORAGE_KEYS.NG_SETTINGS,
    ];
    markErased(settingsKeysToReset);
    for (const key of settingsKeysToReset) localStorage.removeItem(key);
    location.reload();
  };

  // ストレージを初期化（全データ削除）
  const clearAllStorage = async () => {
    const others = isSignedIn ? '\n同じアカウントでサインインしている、ほかのデバイスの分も削除されます。' : '';
    if (!confirm(`全てのデータを削除しますか？\n登録ワード、フォルダ、検索履歴、保存したポストも全て削除されます。${others}`)) return;
    localStorage.removeItem(STORAGE_KEYS.SAVE_POSTS); // 消している間に届いたポストを、また保存しない
    try {
      await clearLog();
    } catch (e) {
      console.error('Failed to delete saved posts', e);
      alert(t('deletePostsFailed')); // 残りのデータは、このまま消す
    }
    markErased(ALL_STORAGE_KEYS);
    forgetBases();
    for (const key of ALL_STORAGE_KEYS) localStorage.removeItem(key);
    location.reload();
  };

  // ★追加: GitHub APIから最新リリース情報を取得
  useEffect(() => {
    const fetchRelease = async () => {
      try {
        const res = await fetch('https://api.github.com/repos/keigoly/liatai/releases/latest');
        if (res.ok) {
          const data = await res.json();
          setReleaseInfo(data);
          if (data.published_at) {
            setIsNewRelease((Date.now() - new Date(data.published_at).getTime()) < 7 * 24 * 60 * 60 * 1000);
          }
        }
      } catch (e) {
        console.error('Failed to fetch release info', e);
      }
    };
    fetchRelease();
  }, []);

  const startEdit = (mode: 'comments' | 'userIds') => {
    setTempNgSettings(JSON.parse(JSON.stringify(ngSettings)));
    setNgEditMode(mode);
    setIsClosing(false);
  };

  const closeModal = (onComplete: () => void) => {
    setIsClosing(true);
    setTimeout(() => {
      onComplete();
      setNgEditMode('none');
      setIsClosing(false);
    }, 280);
  };

  const handleCancel = () => {
    closeModal(() => {
      setTempNgSettings(ngSettings);
    });
  };

  const handleSave = () => {
    closeModal(() => {
      const cleanedSettings: NgSettings = {
        comments: tempNgSettings.comments.filter(w => w.text.trim() !== ''),
        userIds: tempNgSettings.userIds.filter(w => w.text.trim() !== '')
      };
      setNgSettings(cleanedSettings);
    });
  };

  const addNgWord = () => {
    if (ngEditMode === 'none') return;
    const initialText = ngEditMode === 'userIds' ? '@' : '';
    const newWord: NgWord = { id: crypto.randomUUID(), text: initialText, isRegExp: false };

    setTempNgSettings(prev => ({
      ...prev,
      [ngEditMode]: [...prev[ngEditMode], newWord]
    }));
  };

  const updateNgWord = (id: string, updates: Partial<NgWord>) => {
    if (ngEditMode === 'none') return;

    if (ngEditMode === 'userIds' && updates.text !== undefined) {
      if (updates.text.length > 0 && !updates.text.startsWith('@')) {
        updates.text = '@' + updates.text;
      }
    }

    setTempNgSettings(prev => ({
      ...prev,
      [ngEditMode]: prev[ngEditMode].map(w => w.id === id ? { ...w, ...updates } : w)
    }));
  };

  const deleteNgWord = (id: string) => {
    if (ngEditMode === 'none') return;
    setTempNgSettings(prev => ({
      ...prev,
      [ngEditMode]: prev[ngEditMode].filter(w => w.id !== id)
    }));
  };

  const trendTabsLabel = (items: TrendTabItem[]) => {
    const shown = items.filter(({ isOn }) => isOn).length;
    if (shown === 0) return t('trendTabsNone');
    if (shown === items.length) return t('trendTabsAll');
    return t('trendTabsSome').replace('{n}', String(shown)).replace('{all}', String(items.length));
  };
  const trendCountLabel = (n: number) => t('trendCountOption').replace('{n}', String(n));

  const trendIntervalOptions = [
    { label: t('oneMinute'), value: 60000 },
    { label: t('threeMinutes'), value: 180000 },
    { label: t('fiveMinutes'), value: 300000 },
    { label: t('tenMinutes'), value: 600000 },
  ];

  const searchIntervalOptions = [
    { label: t('oneSecond'), value: 1000 },
    { label: t('threeSeconds'), value: 3000 },
    { label: t('fiveSeconds'), value: 5000 },
    { label: t('tenSeconds'), value: 10000 },
  ];

  const colors: ThemeColor[] = ['#1d9bf0', '#ffd400', '#f91880', '#7856ff', '#ff7a00', '#00ba7c'];
  const fontSizes: FontSize[] = [13, 14, 15, 16, 18];

  const renderNgEditorModal = () => {
    if (ngEditMode === 'none') return null;
    const currentList = tempNgSettings[ngEditMode];
    const title = ngEditMode === 'comments' ? t('ngWord') : t('ngUserId');

    const backdropClass = isClosing ? 'animate-fade-out' : 'animate-fade-in';
    const modalClass = isClosing ? 'animate-spring-out' : 'animate-spring-in';

    return (
      <div className={`fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[10px] ${backdropClass}`}>
        <div className={`w-[90%] max-w-[400px] max-h-[80vh] flex flex-col bg-[var(--card-bg-color)] rounded-xl shadow-2xl border border-[var(--border-color)] overflow-hidden ${modalClass}`}>
          <div className="flex items-center justify-between p-4 border-b border-[var(--border-color)] bg-[var(--card-bg-color)]">
            <div className="flex items-center text-base font-bold text-white gap-2">
              <span className="text-gray-400">{t('ngSettings')}</span>
              <span className="text-gray-500">›</span>
              <span>{title}</span>
            </div>
            <button onClick={addNgWord} className="bg-[var(--theme-color)] hover:brightness-110 text-white p-2 rounded-lg transition-all shadow-lg flex items-center gap-1">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
            </button>
          </div>
          <div className="flex items-center px-4 py-2 text-xs font-bold text-gray-400 bg-[var(--bg-color)] border-b border-[var(--border-color)]">
            <div className="flex-1">{t('text')}</div>
            <div className="w-16 text-center">{t('regex')}</div>
            <div className="w-10 text-center">{t('delete')}</div>
          </div>
          <div ref={ngListRef} className="flex-1 overflow-y-auto scrollbar-hide bg-[var(--bg-color)] p-2 space-y-2 min-h-[200px]">
            {currentList.map((word) => (
              <div key={word.id} className="flex items-center p-2 border border-[var(--border-color)] rounded-lg bg-[var(--card-bg-color)] shadow-sm">
                <input
                  type="text"
                  value={word.text}
                  onChange={(e) => updateNgWord(word.id, { text: e.target.value })}
                  placeholder={ngEditMode === 'userIds' ? "@user_id" : "NGワードを入力..."}
                  autoFocus={!word.text || word.text === '@'}
                  className="flex-1 bg-transparent border-none focus:outline-none text-white text-sm placeholder-gray-600 px-2"
                />
                <div className="w-16 flex justify-center">
                  <RegExpSwitch checked={word.isRegExp} onChange={(checked) => updateNgWord(word.id, { isRegExp: checked })} />
                </div>
                <div className="w-10 flex justify-center">
                  <button onClick={() => deleteNgWord(word.id)} className="text-gray-400 hover:text-red-500 transition-colors p-2 rounded-full hover:bg-gray-800">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                  </button>
                </div>
              </div>
            ))}
            {currentList.length === 0 && (
              <div className="flex flex-col items-center justify-center h-40 text-gray-500">
                {ngEditMode === 'userIds' ? (
                  <>
                    <p className="text-sm font-bold">{t('noNgUserIds')}</p>
                    <p className="text-xs mt-1">{t('enterIdStartingWithAt')}</p>
                  </>
                ) : (
                  <>
                    <p className="text-sm">{t('noNgWords')}</p>
                    <p className="text-xs mt-1">{t('addWithPlusButton')}</p>
                  </>
                )}
              </div>
            )}
          </div>
          <div className="flex justify-end gap-3 p-4 border-t border-[var(--border-color)] bg-[var(--card-bg-color)]">
            <button onClick={handleCancel} className="px-5 py-2 text-sm font-bold text-gray-300 hover:text-white transition-colors flex items-center gap-1">
              ✕ {t('cancel')}
            </button>
            <button onClick={handleSave} className="px-6 py-2 text-sm font-bold text-white bg-[var(--theme-color)] rounded-lg hover:brightness-110 shadow-lg transition-all flex items-center gap-2">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path><polyline points="17 21 17 13 7 13 7 21"></polyline><polyline points="7 3 7 8 15 8"></polyline></svg>
              {t('save')}
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <style>{`
        @keyframes spring-in {
          0% { opacity: 0; transform: scale(0.9) translateY(10px); }
          50% { opacity: 1; transform: scale(1.03) translateY(0); }
          100% { opacity: 1; transform: scale(1) translateY(0); }
        }
        @keyframes spring-out {
          0% { opacity: 1; transform: scale(1) translateY(0); }
          20% { opacity: 1; transform: scale(1.02) translateY(0); }
          100% { opacity: 0; transform: scale(0.9) translateY(10px); }
        }
        @keyframes fade-in { from { opacity: 0; } to { opacity: 1; } }
        @keyframes fade-out { from { opacity: 1; } to { opacity: 0; } }

        .animate-spring-in { animation: spring-in 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards; }
        .animate-spring-out { animation: spring-out 0.3s ease-in forwards; }
        .animate-fade-in { animation: fade-in 0.3s ease-out forwards; }
        .animate-fade-out { animation: fade-out 0.3s ease-in forwards; }
      `}</style>

      <div className="p-4 space-y-4" ref={parent}>
        {/* ========== Googleアカウント（v1.3.0 新機能・一番上に配置） ========== */}
        <GoogleAccountSection t={t} />

        {/* 言語設定 */}
        <SettingsAccordion
          title={t('language')}
          currentValueLabel={language === 'ja' ? '日本語' : 'English'}
          currentLabelText={t('currentLabel')}
          isOpen={isLanguageSettingOpen}
          onToggle={() => setIsLanguageSettingOpen(!isLanguageSettingOpen)}
        >
          <div className="p-3 space-y-2">
            <p className="text-xs text-gray-400 mb-3">{t('languageDescription')}</p>
            {[
              { value: 'ja' as const, label: '日本語' },
              { value: 'en' as const, label: 'English' },
            ].map((option) => (
              <label key={option.value} className="flex items-center justify-between p-3 rounded-lg cursor-pointer border border-[var(--border-color)] hover:bg-[var(--card-bg-color)] transition-colors">
                <div className="flex items-center gap-3">
                  <input type="radio" name={`${groupId}-language`} value={option.value} checked={language === option.value} onChange={() => setLanguage(option.value)} className="accent-[var(--theme-color)] w-4 h-4" />
                  <span className="text-sm text-white">{option.label}</span>
                </div>
              </label>
            ))}
          </div>
        </SettingsAccordion>

        {/* 最新のアップデート情報（GitHub連動） */}
        <SettingsAccordion
          title={t('latestUpdate')}
          currentValueLabel={releaseInfo ? releaseInfo.tag_name : '読み込み中...'}
          currentLabelText={t('currentLabel')}
          isOpen={isUpdateInfoOpen}
          onToggle={() => setIsUpdateInfoOpen(!isUpdateInfoOpen)}
          isNew={isNewRelease}
        >
          {releaseInfo ? (
            <div className="p-4 bg-[var(--card-bg-color)]">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-bold text-white">{releaseInfo.name || releaseInfo.tag_name}</span>
                <span className="text-xs text-gray-500">{new Date(releaseInfo.published_at).toLocaleDateString()}</span>
              </div>
              <div className="text-sm text-gray-300 whitespace-pre-wrap max-h-[200px] overflow-y-auto mb-4 p-2 bg-[var(--bg-color)] rounded border border-[var(--border-color)]">
                {releaseInfo.body || t('noUpdateDetails')}
              </div>
              <a
                href={releaseInfo.html_url}
                target="_blank"
                rel="noopener noreferrer"
                className="block w-full text-center py-2 text-sm font-bold text-white bg-gray-700 hover:bg-gray-600 rounded-lg transition-colors border border-gray-600"
              >
                {t('viewOnGitHub')}
              </a>
            </div>
          ) : (
            <div className="p-4 flex justify-center">
              <div className="animate-spin h-5 w-5 border-2 border-[var(--theme-color)] rounded-full border-t-transparent" />
            </div>
          )}
        </SettingsAccordion>

        {/* 新しいウィンドウを最前面で開く */}
        {canStayOnTop && (
          <SettingsAccordion
            title={t('openOnTop')}
            currentValueLabel={t(alwaysOnTop ? 'on' : 'off')}
            currentLabelText={t('currentLabel')}
            isOpen={isOnTopSettingOpen}
            onToggle={() => setIsOnTopSettingOpen(!isOnTopSettingOpen)}
            isNew
          >
            <div className="p-4 flex items-center gap-3">
              <p className="flex-1 text-xs text-gray-400 leading-relaxed">{t('openOnTopNote')}</p>
              <RegExpSwitch checked={alwaysOnTop} onChange={setAlwaysOnTop} label={t('openOnTop')} />
            </div>
          </SettingsAccordion>
        )}

        {/* トレンドの画面のタブ */}
        {trendTabItems && (
          <SettingsAccordion
            title={t('trendTabs')}
            currentValueLabel={trendTabsLabel(trendTabItems)}
            currentLabelText={t('currentLabel')}
            isOpen={isTrendTabsOpen}
            onToggle={() => setIsTrendTabsOpen(!isTrendTabsOpen)}
            isNew
          >
            <TrendTabSettings t={t} items={trendTabItems} onChange={setTrendTabItems} />
          </SettingsAccordion>
        )}

        {/* ランキングを何位まで出すか */}
        <SettingsAccordion
          title={t('trendCount')}
          currentValueLabel={trendCountLabel(trendCount)}
          currentLabelText={t('currentLabel')}
          isOpen={isTrendCountOpen}
          onToggle={() => setIsTrendCountOpen(!isTrendCountOpen)}
          isNew
        >
          <div className="space-y-2">
            {TREND_COUNT_OPTIONS.map((n) => (
              <label key={n} className="flex items-center justify-between p-3 rounded-lg cursor-pointer border border-[var(--border-color)] hover:bg-[var(--card-bg-color)] transition-colors">
                <div className="flex items-center gap-3">
                  <input type="radio" name={`${groupId}-trendCount`} value={n} checked={trendCount === n} onChange={() => setTrendCount(n)} className="accent-[var(--theme-color)] w-4 h-4" />
                  <span className="text-sm text-white">{trendCountLabel(n)}</span>
                </div>
              </label>
            ))}
          </div>
        </SettingsAccordion>

        <SettingsAccordion
          title={t('trendAutoRefreshInterval')}
          currentValueLabel={trendIntervalOptions.find(o => o.value === trendRefreshInterval)?.label || `${trendRefreshInterval / 60000}${language === 'ja' ? '分' : ' min'}`}
          currentLabelText={t('currentLabel')}
          isOpen={isTrendSettingOpen}
          onToggle={() => setIsTrendSettingOpen(!isTrendSettingOpen)}
        >
          <div className="space-y-2">
            {trendIntervalOptions.map((option) => (
              <label key={`trend-${option.value}`} className="flex items-center justify-between p-3 rounded-lg cursor-pointer border border-[var(--border-color)] hover:bg-[var(--card-bg-color)] transition-colors">
                <div className="flex items-center gap-3">
                  <input type="radio" name={`${groupId}-trendRefreshInterval`} value={option.value} checked={trendRefreshInterval === option.value} onChange={() => setTrendRefreshInterval(option.value)} className="accent-[var(--theme-color)] w-4 h-4" />
                  <span className="text-sm text-white">{option.label}</span>
                </div>
              </label>
            ))}
          </div>
          <p className="text-xs text-gray-500 mt-3 px-1">{t('autoRefreshNote')}</p>
        </SettingsAccordion>

        <SettingsAccordion
          title={t('searchAutoRefreshInterval')}
          currentValueLabel={searchIntervalOptions.find(o => o.value === searchRefreshInterval)?.label || `${searchRefreshInterval / 1000}${language === 'ja' ? '秒' : ' sec'}`}
          currentLabelText={t('currentLabel')}
          isOpen={isSearchSettingOpen}
          onToggle={() => setIsSearchSettingOpen(!isSearchSettingOpen)}
        >
          <div className="space-y-2">
            {searchIntervalOptions.map((option, idx) => (
              <label key={`search-${option.value}-${idx}`} className="flex items-center justify-between p-3 rounded-lg cursor-pointer border border-[var(--border-color)] hover:bg-[var(--card-bg-color)] transition-colors">
                <div className="flex items-center gap-3">
                  <input type="radio" name={`${groupId}-searchRefreshInterval`} value={option.value} checked={searchRefreshInterval === option.value} onChange={() => setSearchRefreshInterval(option.value)} className="accent-[var(--theme-color)] w-4 h-4" />
                  <span className="text-sm text-white">{option.label}</span>
                </div>
              </label>
            ))}
          </div>
          <p className="text-xs text-gray-500 mt-3 px-1">{t('autoRefreshNote')}</p>
        </SettingsAccordion>

        {/* グラフ表示期間のデフォルト設定 */}
        <SettingsAccordion
          title="ポスト数グラフの表示期間"
          currentValueLabel={GRAPH_PERIOD_OPTIONS.find(o => o.value === graphDefaultPeriod)?.label || '6時間'}
          currentLabelText={t('currentLabel')}
          isOpen={isGraphPeriodOpen}
          onToggle={() => setIsGraphPeriodOpen(!isGraphPeriodOpen)}
        >
          <div className="space-y-2">
            {GRAPH_PERIOD_OPTIONS.map((option) => (
              <label key={option.value} className="flex items-center justify-between p-3 rounded-lg cursor-pointer border border-[var(--border-color)] hover:bg-[var(--card-bg-color)] transition-colors">
                <div className="flex items-center gap-3">
                  <input type="radio" name={`${groupId}-graphDefaultPeriod`} value={option.value} checked={graphDefaultPeriod === option.value} onChange={() => setGraphDefaultPeriod(option.value)} className="accent-[var(--theme-color)] w-4 h-4" />
                  <span className="text-sm text-white">{option.label}</span>
                </div>
              </label>
            ))}
          </div>
          <p className="text-xs text-gray-500 mt-3 px-1">検索時にポスト数グラフに表示するデフォルトの期間を選択します。</p>
        </SettingsAccordion>

        {/* ベストポスト更新間隔 */}
        <SettingsAccordion
          title={language === 'ja' ? 'ベストポスト更新間隔' : 'Best Post Refresh Interval'}
          currentValueLabel={BEST_POST_INTERVAL_OPTIONS.find(o => o.value === bestPostInterval)?.label || `${bestPostInterval / 60000}${language === 'ja' ? '分' : ' min'}`}
          currentLabelText={t('currentLabel')}
          isOpen={isBestPostOpen}
          onToggle={() => setIsBestPostOpen(!isBestPostOpen)}
        >
          <div className="space-y-2">
            {BEST_POST_INTERVAL_OPTIONS.map((option, idx) => (
              <label key={`best-${option.value}-${idx}`} className="flex items-center justify-between p-3 rounded-lg cursor-pointer border border-[var(--border-color)] hover:bg-[var(--card-bg-color)] transition-colors">
                <div className="flex items-center gap-3">
                  <input type="radio" name={`${groupId}-bestPostInterval`} value={option.value} checked={bestPostInterval === option.value} onChange={() => setBestPostInterval(option.value)} className="accent-[var(--theme-color)] w-4 h-4" />
                  <span className="text-sm text-white">{option.label}</span>
                </div>
              </label>
            ))}
          </div>
          <p className="text-xs text-gray-500 mt-3 px-1">{language === 'ja' ? 'ベストポストが更新される間隔です。短くすると頻繁に新しいベストポストが表示されます。' : 'How often the best post updates. Shorter intervals show new best posts more frequently.'}</p>
        </SettingsAccordion>

        <SettingsAccordion
          title={t('ngSettings')}
          currentValueLabel={`${ngSettings.comments.length + ngSettings.userIds.length}件`}
          currentLabelText={t('currentLabel')}
          isOpen={isNgSettingOpen}
          onToggle={() => setIsNgSettingOpen(!isNgSettingOpen)}
        >
          <div className="p-2 space-y-2">
            {[
              { key: 'comments', label: t('ngWord'), count: ngSettings.comments.length },
              { key: 'userIds', label: t('ngUserId'), count: ngSettings.userIds.length },
            ].map(item => (
              <div key={item.key} className="flex items-center justify-between p-3 bg-[var(--card-bg-color)] rounded-lg border border-[var(--border-color)]">
                <div>
                  <div className="text-sm font-bold text-white">{item.label}</div>
                  <div className="text-xs text-gray-400">{item.count}{t('items')}</div>
                </div>
                <button onClick={() => startEdit(item.key as 'comments' | 'userIds')} className="px-4 py-2 text-sm font-bold text-white bg-[var(--card-bg-color)] border border-[var(--border-color)] rounded-lg hover:bg-[var(--bg-color)] transition-all flex items-center gap-1">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"></path></svg>
                  {t('edit')}
                </button>
              </div>
            ))}
            <p className="text-xs text-gray-500 px-1 mt-2">{t('ngSettingsNote')}</p>
          </div>
        </SettingsAccordion>

        <SettingsAccordion
          title={t('design')}
          currentValueLabel={t('fontSizeThemeBackground')}
          currentLabelText={t('currentLabel')}
          isOpen={isDesignSettingOpen}
          onToggle={() => setIsDesignSettingOpen(!isDesignSettingOpen)}
        >
          <div className="p-2 space-y-6">
            <div>
              <div className="text-xs text-gray-400 font-bold mb-3">{t('fontSize')}</div>
              <div className="flex items-center justify-between bg-[var(--card-bg-color)] rounded-full px-4 py-3 border border-[var(--border-color)]">
                <span className="text-xs text-gray-500">Aa</span>
                <div className="flex-1 mx-4 flex justify-between items-center relative">
                  <div className="absolute left-0 right-0 h-1 bg-gray-600 rounded-full z-0"></div>
                  {fontSizes.map((size) => (
                    <div key={size} onClick={() => setFontSize(size)} className={`w-4 h-4 rounded-full z-10 cursor-pointer transition-all duration-200 ${fontSize === size ? 'bg-[var(--theme-color)] scale-125 ring-2 ring-[var(--bg-color)]' : 'bg-gray-500 hover:bg-gray-400'}`}></div>
                  ))}
                </div>
                <span className="text-lg text-gray-500">Aa</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-gray-400 font-bold mb-3">{t('color')}</div>
              <div className="flex justify-between items-center bg-[var(--card-bg-color)] rounded-xl px-4 py-3 border border-[var(--border-color)]">
                {colors.map((color) => (
                  <div key={color} onClick={() => setThemeColor(color)} className="w-8 h-8 rounded-full cursor-pointer flex items-center justify-center transition-transform hover:scale-110" style={{ backgroundColor: color }}>
                    {themeColor === color && (<svg width="16" height="16" viewBox="0 0 24 24" fill="white"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" /></svg>)}
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="text-xs text-gray-400 font-bold mb-3">{t('background')}</div>
              <div className="flex flex-col gap-2 bg-[var(--card-bg-color)] p-2 rounded-xl border border-[var(--border-color)]">
                {[{ mode: 'default', labelKey: 'default' as const, color: '#15202b' }, { mode: 'darkblue', labelKey: 'darkBlue' as const, color: '#273340' }, { mode: 'black', labelKey: 'black' as const, color: '#000000' }].map((item) => (
                  <div key={item.mode} onClick={() => setBgMode(item.mode as BgMode)} className={`w-full p-3 rounded-lg cursor-pointer border-2 transition-all flex items-center gap-3 ${bgMode === item.mode ? 'border-[var(--theme-color)]' : 'border-transparent hover:brightness-110'}`} style={{ backgroundColor: item.color }}>
                    <div className={`w-4 h-4 rounded-full border border-gray-500 flex items-center justify-center flex-shrink-0 ${bgMode === item.mode ? 'bg-[var(--theme-color)] border-transparent' : ''}`}>
                      {bgMode === item.mode && <svg width="10" height="10" viewBox="0 0 24 24" fill="white"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" /></svg>}
                    </div>
                    <span className="text-sm text-white font-bold">{t(item.labelKey)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </SettingsAccordion>

        {/* 表示したポストの保存 */}
        <SettingsAccordion
          title={t('savePosts')}
          currentValueLabel={t(savePosts ? 'saving' : 'notSaving')}
          currentLabelText={t('currentLabel')}
          isOpen={isSavePostsOpen}
          onToggle={() => setIsSavePostsOpen(!isSavePostsOpen)}
          isNew
        >
          <div className="p-4 flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <p className="flex-1 text-xs text-gray-400 leading-relaxed">{t('savePostsNote').replace('{n}', String(PAST.DAYS))}</p>
              <RegExpSwitch checked={savePosts === true} onChange={setSavePosts} label={t('savePosts')} />
            </div>
            <SavedPosts t={t} language={language} />
          </div>
        </SettingsAccordion>

        {/* ストレージセクション */}
        <SettingsAccordion
          title={t('storage')}
          currentValueLabel={`${(storageSize.total / 1024).toFixed(1)} KB`}
          currentLabelText={t('currentLabel')}
          isOpen={isStorageSettingOpen}
          onToggle={() => { setIsStorageSettingOpen(!isStorageSettingOpen); updateStorageSize(); }}
        >
          <div className="p-4 flex flex-col gap-4">
            {/* ストレージ使用量 */}
            <div className="flex justify-between text-xs text-gray-400 border-b border-[var(--border-color)] pb-3">
              <span>{t('total')}: {(storageSize.total / 1024).toFixed(1)} KB</span>
              <span>{t('settingsData')}: {(storageSize.settings / 1024).toFixed(1)} KB</span>
              <span>{t('other')}: {(storageSize.other / 1024).toFixed(1)} KB</span>
            </div>

            {/* インポート */}
            <div className="flex justify-between items-center">
              <div>
                <div className="text-sm font-bold text-white">{t('importSettings')}</div>
              </div>
              <button
                onClick={importSettings}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--theme-color)] text-[var(--theme-color)] text-xs font-bold hover:bg-[var(--theme-color)] hover:text-white transition-colors"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>
                {t('import')}
              </button>
            </div>

            {/* エクスポート */}
            <div className="flex justify-between items-center">
              <div>
                <div className="text-sm font-bold text-white">{t('exportSettings')}</div>
              </div>
              <button
                onClick={exportSettings}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--theme-color)] text-[var(--theme-color)] text-xs font-bold hover:bg-[var(--theme-color)] hover:text-white transition-colors"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" /></svg>
                {t('export')}
              </button>
            </div>

            {/* リセット */}
            <div className="flex justify-between items-center border-t border-[var(--border-color)] pt-3">
              <div>
                <div className="text-sm font-bold text-white">{t('resetSettings')}</div>
                <div className="text-xs text-gray-500">{t('resetSettingsDesc')}</div>
              </div>
              <button
                onClick={resetSettings}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-pink-500 text-pink-500 text-xs font-bold hover:bg-pink-500 hover:text-white transition-colors"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /></svg>
                {t('reset')}
              </button>
            </div>

            {/* 初期化 */}
            <div className="flex justify-between items-center">
              <div>
                <div className="text-sm font-bold text-white">{t('initializeStorage')}</div>
                <div className="text-xs text-gray-500">{t('initializeStorageDesc')}</div>
              </div>
              <button
                onClick={clearAllStorage}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-500 text-red-500 text-xs font-bold hover:bg-red-500 hover:text-white transition-colors"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></svg>
                {t('initialize')}
              </button>
            </div>
          </div>
        </SettingsAccordion>

        <SettingsAccordion
          title={t('helpAndSupport')}
          isOpen={isOtherSettingOpen}
          onToggle={() => setIsOtherSettingOpen(!isOtherSettingOpen)}
        >
          <div className="flex flex-col bg-[var(--card-bg-color)]">

            {/* 1. 不具合の報告 */}
            <a
              href="https://docs.google.com/forms/d/e/1FAIpQLSeUlF5s7vgcG0RrISNrAwLKhMQTvJpndH8e31Z_WHF081McEA/viewform?usp=dialog"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 p-4 border-b border-[var(--border-color)] hover:bg-[var(--bg-color)] transition-colors group"
            >
              <div className="p-2 rounded-full bg-red-500/10 text-red-400 group-hover:bg-red-500/20 transition-colors">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg>
              </div>
              <div className="flex-1">
                <div className="text-sm font-bold text-white">{t('reportBug')}</div>
                <div className="text-xs text-gray-500">{t('reportBugDesc')}</div>
              </div>
              <svg className="text-gray-500" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></svg>
            </a>

            {/* 1.5 プライバシーポリシー */}
            <a
              href="https://github.com/keigoly/Liatai/blob/main/PRIVACY.md"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 p-4 border-b border-[var(--border-color)] hover:bg-[var(--bg-color)] transition-colors group"
            >
              <div className="p-2 rounded-full bg-blue-500/10 text-blue-400 group-hover:bg-blue-500/20 transition-colors">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg>
              </div>
              <div className="flex-1">
                <div className="text-sm font-bold text-white">{t('privacyPolicy')}</div>
                <div className="text-xs text-gray-500">{t('privacyPolicyDesc')}</div>
              </div>
              <svg className="text-gray-500" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></svg>
            </a>

            {/* 2. GitHub ソースコード */}
            <a
              href="https://github.com/keigoly/Liatai"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 p-4 border-b border-[var(--border-color)] hover:bg-[var(--bg-color)] transition-colors group"
            >
              <div className="p-2 rounded-full bg-gray-700/30 text-white group-hover:bg-gray-700/50 transition-colors">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" /></svg>
              </div>
              <div className="flex-1">
                <div className="text-sm font-bold text-white">{t('sourceCode')}</div>
                <div className="text-xs text-gray-500">{t('sourceCodeDesc')}</div>
              </div>
              <svg className="text-gray-500" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></svg>
            </a>

            {/* 3. Amazon 欲しいものリスト */}
            <a
              href="https://www.amazon.jp/hz/wishlist/ls/EB28J89CZWVI?ref_=wl_share"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 p-4 hover:bg-[var(--bg-color)] transition-colors group"
            >
              <div className="p-2 rounded-full bg-orange-500/10 text-orange-400 group-hover:bg-orange-500/20 transition-colors">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 12v10H4V12" /><path d="M2 7h20v5H2z" /><path d="M12 22V7" /><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z" /><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z" /></svg>
              </div>
              <div className="flex-1">
                <div className="text-sm font-bold text-white">{t('supportDeveloper')}</div>
                <div className="text-xs text-gray-500">{t('supportDeveloperDesc')}</div>
              </div>
              <svg className="text-gray-500" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></svg>
            </a>

            {/* 4. 開発者が製作した拡張機能一覧 */}
            <a
              href="https://keigoly.jp/apps"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 p-4 hover:bg-[var(--bg-color)] transition-colors group"
            >
              <div className="p-2 rounded-full bg-blue-500/10 group-hover:bg-blue-500/20 transition-colors overflow-hidden">
                <img src="/chrome-webstore-icon.png" alt="" width="20" height="20" className="object-contain" />
              </div>
              <div className="flex-1">
                <div className="text-sm font-bold text-white">開発者が製作した拡張機能一覧</div>
                <div className="text-xs text-gray-500">keigoly.jp/apps</div>
              </div>
              <svg className="text-gray-500" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></svg>
            </a>

            {/* 5. 開発者のオフィシャルサイト */}
            <a
              href="https://keigoly.jp/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 p-4 hover:bg-[var(--bg-color)] transition-colors group"
            >
              <div className="p-2 rounded-full bg-cyan-500/10 group-hover:bg-cyan-500/20 transition-colors overflow-hidden">
                <img src="/developer-icon.png" alt="" width="20" height="20" className="object-contain" />
              </div>
              <div className="flex-1">
                <div className="text-sm font-bold text-white">{t('developerSite')}</div>
                <div className="text-xs text-gray-500">{t('developerSiteDesc')}</div>
              </div>
              <svg className="text-gray-500" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></svg>
            </a>

          </div>
        </SettingsAccordion>
      </div>

      {renderNgEditorModal()}
    </>
  );
};