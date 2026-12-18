import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import ConnectionStatus from './components/common/ConnectionStatus.jsx'

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(error => {
      console.warn('Offline fallback unavailable', error)
    })
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
    <ConnectionStatus />
  </StrictMode>,
)
