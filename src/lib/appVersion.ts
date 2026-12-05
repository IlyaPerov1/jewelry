import { registerSW } from 'virtual:pwa-register'

const APP_VERSION = import.meta.env.VITE_APP_VERSION || 'development'
const UPDATE_ATTEMPT_KEY = 'yuvelirika.appVersion.updateAttempt'
const VERSION_CHECK_TIMEOUT_MS = 1200
const SERVICE_WORKER_CHECK_INTERVAL_MS = 30 * 60 * 1000

async function checkServiceWorkerForUpdates(registration: ServiceWorkerRegistration | undefined) {
  if (!registration || !navigator.onLine) return
  try {
    await registration.update()
  } catch {
    // Keep using the current cached app when the network or VPN is unavailable.
  }
}

const updateServiceWorker = registerSW({
  immediate: true,
  onRegisteredSW: (_serviceWorkerUrl, registration) => {
    if (!registration) return

    // Check periodically and when employees return to the app or regain connectivity.
    // A new worker downloads in the background and waits until the next sign-in to activate.
    void checkServiceWorkerForUpdates(registration)
    window.setInterval(() => {
      void checkServiceWorkerForUpdates(registration)
    }, SERVICE_WORKER_CHECK_INTERVAL_MS)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        void checkServiceWorkerForUpdates(registration)
      }
    })
    window.addEventListener('online', () => {
      void checkServiceWorkerForUpdates(registration)
    })
  },
})

export async function reloadIfNewVersionIsAvailable() {
  if (APP_VERSION === 'development') return

  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), VERSION_CHECK_TIMEOUT_MS)

  try {
    const url = new URL(`${import.meta.env.BASE_URL}version.json`, window.location.href)
    url.searchParams.set('check', String(Date.now()))
    const response = await fetch(url, { cache: 'no-store', signal: controller.signal })
    if (!response.ok) return

    const versionData = await response.json() as { version?: string }
    const latestVersion = versionData.version
    if (!latestVersion || latestVersion === APP_VERSION) {
      sessionStorage.removeItem(UPDATE_ATTEMPT_KEY)
      return
    }

    // Avoid a reload loop if the browser cannot install the new service worker.
    if (sessionStorage.getItem(UPDATE_ATTEMPT_KEY) === latestVersion) {
      sessionStorage.removeItem(UPDATE_ATTEMPT_KEY)
      return
    }
    sessionStorage.setItem(UPDATE_ATTEMPT_KEY, latestVersion)

    const registration = 'serviceWorker' in navigator
      ? await navigator.serviceWorker.getRegistration().catch(() => undefined)
      : undefined
    if (registration) {
      await Promise.race([
        registration.update().catch(() => undefined),
        new Promise<void>((resolve) => window.setTimeout(resolve, 3000)),
      ])
      await Promise.race([
        updateServiceWorker(true).catch(() => undefined),
        new Promise<void>((resolve) => window.setTimeout(resolve, 3000)),
      ])
    }

    window.location.reload()
  } catch {
    // If the network or VPN is unavailable, let the employee continue with this build.
  } finally {
    window.clearTimeout(timeout)
  }
}
