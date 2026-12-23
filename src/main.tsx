import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { AppWindow } from './components/AppWindow'
import { runMigration } from './utils/migration'
import { initBridge } from './lib/nextgentv-bridge'
import { openOnTopIfAsked } from './utils/newWindow'

// v1.0.x → v1.1.0 ストレージマイグレーション
runMigration();

// NextGenTV iframe 埋め込み時の postMessage ブリッジ初期化
initBridge();

// 最前面で開くためのウィンドウなら、ここから最前面のウィンドウを開く
void openOnTopIfAsked();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppWindow />
  </StrictMode>,
)
