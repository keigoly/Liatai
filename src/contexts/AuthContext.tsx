// src/contexts/AuthContext.tsx
// 認証コンテキストプロバイダー

import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { useAuth, type UseAuthReturn } from '../hooks/useAuth';
import { startSyncListeners, stopSyncListeners, removeUserProfile } from '../services/syncService';
import { forgetUnsent } from '../utils/unsentChanges';

const AuthContext = createContext<UseAuthReturn | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();

  // 同期ライフサイクル管理
  useEffect(() => {
    if (!auth.user) {
      stopSyncListeners();
      return;
    }

    const uid = auth.user.uid;

    // 前の版がサーバーに書いていた、使っていないアカウントの情報を消す
    removeUserProfile(uid);

    // リアルタイム同期リスナーを開始（サーバーにまだ何も無ければ、この端末の分を送る）
    startSyncListeners(uid);

    return () => {
      stopSyncListeners();
    };
  }, [auth.user]);

  // サインアウトしたら、まだ届いていない変更の記録を消す（次は別のアカウントかもしれない）
  const isSignedOut = !auth.user && !auth.isLoading;
  useEffect(() => {
    if (isSignedOut) forgetUnsent();
  }, [isSignedOut]);

  return (
    <AuthContext.Provider value={auth}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuthContext(): UseAuthReturn {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuthContext must be used within AuthProvider');
  }
  return context;
}
