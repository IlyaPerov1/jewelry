import { supabase, WORKSHOP_KEY } from './supabase'

export interface Workshop { id: string; name: string; address: string }
export const WORKSHOP_CHANGED_EVENT = 'yuvelirika:workshop-changed'

let workshopsCache: { loadedAt: number; items: Workshop[] } | null = null

export async function listWorkshops(): Promise<Workshop[]> {
  if (workshopsCache && Date.now() - workshopsCache.loadedAt < 60_000) return workshopsCache.items
  const { data, error } = await supabase.from('workshops').select('id,name,address').order('created_at').order('id')
  if (error) throw error
  const items = (data ?? []) as Workshop[]
  workshopsCache = { loadedAt: Date.now(), items }
  return items
}

export async function createWorkshop(name: string, address: string): Promise<Workshop> {
  const { data, error } = await supabase.from('workshops').insert({ name, address }).select('id,name,address').single()
  if (error) throw error
  const { error: settingError } = await supabase.from('settings').upsert([
    { workshop_id: data.id, key: 'address', value: address },
    { workshop_id: data.id, key: 'work_hours', value: '' },
    { workshop_id: data.id, key: 'sms_template', value: 'Ваш заказ №{number} готов.' },
    { workshop_id: data.id, key: 'order_start_repair', value: '1' },
    { workshop_id: data.id, key: 'order_start_custom', value: '1' },
  ])
  if (settingError) throw settingError
  workshopsCache = null
  return data as Workshop
}

export function selectWorkshop(workshop: Workshop) {
  localStorage.setItem(WORKSHOP_KEY, workshop.id)
  localStorage.setItem(`${WORKSHOP_KEY}.details`, JSON.stringify(workshop))
  window.dispatchEvent(new Event(WORKSHOP_CHANGED_EVENT))
}

export function activeWorkshop(): Workshop | null {
  try { return JSON.parse(localStorage.getItem(`${WORKSHOP_KEY}.details`) || 'null') as Workshop | null }
  catch { return null }
}
