import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// 外部フォントを待たずに起動し、取得できた時点で適用する。
const fonts = document.querySelector<HTMLLinkElement>('#web-fonts')
if (fonts) {
  if (fonts.sheet) fonts.media = 'all'
  else fonts.addEventListener('load', () => { fonts.media = 'all' }, { once: true })
}

// データ消去防止のおまじない（CLAUDE.md 6-7）。対応していないブラウザでは無視される
void navigator.storage?.persist?.()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
