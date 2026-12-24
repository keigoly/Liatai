/// <reference types="chrome" />
// ↑ この1行を必ず一番上に追加してください

chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error: unknown) => console.error(error));

// メッセージハンドラ
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // 拡張機能自身からのメッセージのみ受け付ける
  if (sender.id !== chrome.runtime.id) return;

  // 認証トークンリフレッシュハンドラ
  if (message.action === 'refreshAuthToken') {
    chrome.identity.getAuthToken({ interactive: false }, (token) => {
      if (chrome.runtime.lastError) {
        sendResponse({ success: false, error: chrome.runtime.lastError.message });
      } else {
        sendResponse({ success: true, token });
      }
    });
    return true; // 非同期レスポンス
  }
});