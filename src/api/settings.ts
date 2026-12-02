import { currentWorkshopId, supabase } from './supabase'

export async function getSettings(): Promise<Record<string, unknown>> {
  const { data, error } = await supabase.from('settings').select('key,value').eq('workshop_id', currentWorkshopId())
  if (error) throw error
  return Object.fromEntries((data ?? []).map((r) => [r.key as string, r.value]))
}
export async function setSetting(key: string, value: unknown) {
  const { error } = await supabase.from('settings').upsert({ workshop_id: currentWorkshopId(), key, value })
  if (error) throw error
  if (key === 'address') {
    const { error: workshopError } = await supabase.from('workshops').update({ address: String(value) }).eq('id', currentWorkshopId())
    if (workshopError) throw workshopError
    try {
      const k = 'yuvelirika.activeWorkshop.details'
      const details = JSON.parse(localStorage.getItem(k) || '{}')
      localStorage.setItem(k, JSON.stringify({ ...details, address: String(value) }))
      window.dispatchEvent(new Event('workshop-updated'))
    } catch { /* active workshop will refresh on next selection */ }
  }
}
