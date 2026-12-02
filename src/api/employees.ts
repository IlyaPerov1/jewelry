import { currentWorkshopId, supabase } from './supabase'
import type { Employee } from '../types/db'

export async function listEmployees(includeDeleted = false): Promise<Employee[]> {
  let q = supabase.from('employees').select('*').eq('workshop_id', currentWorkshopId()).order('name')
  if (!includeDeleted) q = q.is('deleted_at', null)
  const { data, error } = await q
  if (error) throw error
  return data as Employee[]
}
export async function addEmployee(name: string) {
  const { error } = await supabase.from('employees').insert({ name, workshop_id: currentWorkshopId() })
  if (error) throw error
}
export async function renameEmployee(id: string, name: string) {
  const { error } = await supabase.from('employees').update({ name }).eq('workshop_id', currentWorkshopId()).eq('id', id)
  if (error) throw error
}
export async function deleteEmployee(id: string) {
  const { error } = await supabase.from('employees').update({ deleted_at: new Date().toISOString() }).eq('workshop_id', currentWorkshopId()).eq('id', id)
  if (error) throw error
}
