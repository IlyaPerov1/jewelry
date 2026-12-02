import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string

export const supabase = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true },
})
export const MASTER_EMAIL = (import.meta.env.VITE_MASTER_EMAIL as string) || 'master@yuvelirika.local'

export const WORKSHOP_KEY = 'yuvelirika.activeWorkshop'
export function currentWorkshopId() {
  return localStorage.getItem(WORKSHOP_KEY) || ''
}
