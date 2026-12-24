// src/contexts/AuthContext.tsx
// 認証コンテキストプロバイダー

import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { useAuth, type UseAuthReturn } from '../hooks/useAuth';
import {
  uploadInitialData,
  startSyncListeners,
  stopSyncListeners,
  removeUserProfile,
  pullFromRemote,
} from '../services/syncService';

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

    // 初回同期: リモートにデータがなければローカルデータをアップロード
    const initSync = async () => {
      try {
        const remoteSettings = await pullFromRemote(uid, 'settings');
        if (!remoteSettings) {
          // リモートにデータがない = 初回サインイン → ローカルデータをアップロード
          await uploadInitialData(uid);
        }
        // リアルタイム同期リスナーを開始
        startSyncListeners(uid);
      } catch (err) {
        console.error('[Sync] Failed to initialize sync:', err);
        // エラーでもリスナーは開始（オフラインキャッシュが利用可能）
        startSyncListeners(uid);
      }
    };

    initSync();

    return () => {
      stopSyncListeners();
    };
  }, [auth.user]);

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
