import { supabase } from './supabase'

export async function getSettings(): Promise<Record<string, unknown>> {
  const { data, error } = await supabase.from('settings').select('key,value')
  if (error) throw error
  return Object.fromEntries((data ?? []).map((r) => [r.key as string, r.value]))
}
export async function setSetting(key: string, value: unknown) {
  const { error } = await supabase.from('settings').upsert({ key, value })
  if (error) throw error
}
