import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string

const REQUEST_TIMEOUT_MS = 30_000

async function fetchWithTimeout(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const controller = new AbortController()
  const requestSignal = init?.signal ?? (input instanceof Request ? input.signal : undefined)
  const abortFromRequest = () => controller.abort(requestSignal?.reason)
  if (requestSignal?.aborted) abortFromRequest()
  else requestSignal?.addEventListener('abort', abortFromRequest, { once: true })

  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, REQUEST_TIMEOUT_MS)

  try {
    return await fetch(input, { ...init, signal: controller.signal })
  } catch (error) {
    if (timedOut) throw new Error('Supabase не ответил за 30 секунд. Проверьте интернет или VPN и попробуйте ещё раз.')
    throw error
  } finally {
    clearTimeout(timer)
    requestSignal?.removeEventListener('abort', abortFromRequest)
  }
}

export const supabase = createClient(url, key, {
  global: { fetch: fetchWithTimeout },
  auth: { persistSession: true, autoRefreshToken: true },
})
export const MASTER_EMAIL = (import.meta.env.VITE_MASTER_EMAIL as string) || 'master@yuvelirika.local'

export const WORKSHOP_KEY = 'yuvelirika.activeWorkshop'
export function currentWorkshopId() {
  return localStorage.getItem(WORKSHOP_KEY) || ''
}
