import { useSyncExternalStore } from 'react'

function watchConnection(update) {
  window.addEventListener('online', update)
  window.addEventListener('offline', update)
  return () => {
    window.removeEventListener('online', update)
    window.removeEventListener('offline', update)
  }
}

export default function ConnectionStatus() {
  const online = useSyncExternalStore(watchConnection, () => navigator.onLine)
  return online ? null : (
    <div className="connection-notice" role="status">
      Offline. Lead board changes can queue in this tab.
    </div>
  )
}
