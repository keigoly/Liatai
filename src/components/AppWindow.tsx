// src/components/AppWindow.tsx
// 画面の入れもの。画面を最前面のウィンドウへ移している間は、代わりに、戻すためのボタンを出す（ふだんは、しまってあって見えない）

import { useEffect, useSyncExternalStore } from 'react';
import App from '../App';
import { DEFAULTS, STORAGE_KEYS } from '../constants/index';
import { AuthProvider } from '../contexts/AuthContext';
import { useTheme } from '../hooks/index';
import { translations } from '../i18n/translations';
import { getPlace, moveBackByUser, notifyDrawn, watchPlace } from '../utils/newWindow';
import { loadStorage } from '../utils/storage';

const ShownOnTop = () => {
  const text = translations[loadStorage(STORAGE_KEYS.LANGUAGE, DEFAULTS.LANGUAGE)];
  const themeStyles = useTheme({
    themeColor: loadStorage(STORAGE_KEYS.THEME_COLOR, DEFAULTS.THEME_COLOR),
    bgMode: loadStorage(STORAGE_KEYS.BG_MODE, DEFAULTS.BG_MODE),
    fontSize: loadStorage(STORAGE_KEYS.FONT_SIZE, DEFAULTS.FONT_SIZE),
  });
  return (
    <main style={themeStyles} className="h-screen flex flex-col items-center justify-center gap-4 p-6 bg-[var(--bg-color)] text-center text-gray-400">
      <p>{text.shownOnTop}</p>
      <button onClick={() => void moveBackByUser()} className="px-4 py-2 rounded-full bg-[var(--theme-color)] text-white text-sm font-bold hover:brightness-90 transition-all">
        {text.showHere}
      </button>
    </main>
  );
};

export const AppWindow = () => {
  const place = useSyncExternalStore(watchPlace, getPlace);
  useEffect(notifyDrawn, []);
  if (place === 'opening') return null;
  if (place === 'onTop') return <ShownOnTop />;
  return (
    <AuthProvider>
      <App />
    </AuthProvider>
  );
};
