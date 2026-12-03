import { currentWorkshopId, supabase } from './supabase'
import type { Employee } from '../types/db'

// Employee lists change rarely and are reused on several screens. Keep them briefly
// so navigation does not trigger another round trip over a slow VPN.
const CACHE_MS = 30_000
const cache = new Map<string, { savedAt: number; employees: Employee[] }>()

function clearWorkshopCache(workshopId: string) {
  cache.delete(`${workshopId}:active`)
  cache.delete(`${workshopId}:all`)
}

export async function listEmployees(includeDeleted = false): Promise<Employee[]> {
  const workshopId = currentWorkshopId()
  const key = `${workshopId}:${includeDeleted ? 'all' : 'active'}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.savedAt < CACHE_MS) return hit.employees

  let q = supabase.from('employees').select('*').eq('workshop_id', workshopId).order('name')
  if (!includeDeleted) q = q.is('deleted_at', null)
  const { data, error } = await q
  if (error) throw error
  const employees = (data ?? []) as Employee[]
  cache.set(key, { savedAt: Date.now(), employees })
  return employees
}
export async function addEmployee(name: string) {
  const { error } = await supabase.from('employees').insert({ name, workshop_id: currentWorkshopId() })
  if (error) throw error
  clearWorkshopCache(currentWorkshopId())
}
export async function renameEmployee(id: string, name: string) {
  const workshopId = currentWorkshopId()
  const { error } = await supabase.from('employees').update({ name }).eq('workshop_id', workshopId).eq('id', id)
  if (error) throw error
  clearWorkshopCache(workshopId)
}
export async function deleteEmployee(id: string) {
  const workshopId = currentWorkshopId()
  const { error } = await supabase.from('employees').update({ deleted_at: new Date().toISOString() }).eq('workshop_id', workshopId).eq('id', id)
  if (error) throw error
  clearWorkshopCache(workshopId)
}
