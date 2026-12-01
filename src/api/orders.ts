import { supabase } from './supabase'
import { compressImage } from '../lib/image'
import { todayISO } from '../lib/format'
import type {
  HistoryRow, Order, OrderComment, OrderMaterial, OrderStatus, OrderType, OrderWork, Passport,
} from '../types/db'

// Паспортные колонки закрыты от чтения, поэтому "select *" использовать нельзя.
const ORDER_COLS =
  'id,number,type,customer_name,phone,address,division,service_code,metal_price,employee_id,requires_pb,status,sketch_type,sketch_path,prepayment,due_date,pb_printed_at,created_at'
const WITH_ROWS = `${ORDER_COLS},order_materials(*),order_works(*)`

const byPos = (a: { pos?: number }, b: { pos?: number }) => (a.pos ?? 0) - (b.pos ?? 0)
function norm(o: unknown): Order {
  const x = o as Order
  return {
    ...x,
    order_materials: [...(x.order_materials ?? [])].sort(byPos),
    order_works: [...(x.order_works ?? [])].sort(byPos),
  }
}

export interface OrderInput {
  customer_name: string
  phone: string
  address: string
  division: string
  service_code: string
  metal_price: string
  employee_id: string
  requires_pb: boolean
  sketch_type: 'photo' | 'blank'
  sketch_path: string | null
  prepayment: number
  due_date: string
  passport_series?: string // если ключа нет — паспорт не меняется
  passport_number?: string
}

export async function createOrder(
  order: OrderInput & { type: OrderType },
  materials: OrderMaterial[],
  works: OrderWork[],
  comment: string,
) {
  const { data, error } = await supabase.rpc('create_order', {
    p_order: order, p_materials: materials, p_works: works, p_comment: comment || null,
  })
  if (error) throw error
  return data as { id: string; number: string }
}

export async function updateOrder(id: string, order: OrderInput, materials: OrderMaterial[], works: OrderWork[]) {
  const { error } = await supabase.rpc('update_order', {
    p_order_id: id, p_order: order, p_materials: materials, p_works: works,
  })
  if (error) throw error
}

export async function setWorks(id: string, works: OrderWork[]) {
  const { error } = await supabase.rpc('set_works', { p_order_id: id, p_works: works })
  if (error) throw error
}

export async function completeOrder(id: string, materials: OrderMaterial[]) {
  const { error } = await supabase.rpc('complete_order', { p_order_id: id, p_materials: materials })
  if (error) throw error
}

export async function listOrders(o: { statuses: OrderStatus[]; search?: string; type?: OrderType | '' }) {
  let q = supabase
    .from('orders')
    .select(WITH_ROWS)
    .in('status', o.statuses)
    .order('created_at', { ascending: false })
    .limit(300)
  if (o.type) q = q.eq('type', o.type)
  const s = (o.search ?? '').replace(/[,()%*\\]/g, ' ').trim()
  if (s) q = q.or(`customer_name.ilike.%${s}%,phone.ilike.%${s}%,number.ilike.%${s}%`)
  const { data, error } = await q
  if (error) throw error
  return (data ?? []).map(norm)
}

export async function listPbBatch(includePrinted: boolean) {
  let q = supabase
    .from('orders')
    .select(WITH_ROWS)
    .eq('type', 'custom')
    .eq('requires_pb', true)
    .neq('status', 'refused')
    .order('created_at', { ascending: true })
  if (!includePrinted) q = q.is('pb_printed_at', null)
  const { data, error } = await q
  if (error) throw error
  return (data ?? []).map(norm)
}

export async function getOrder(id: string) {
  const { data, error } = await supabase.from('orders').select(WITH_ROWS).eq('id', id).single()
  if (error) throw error
  return norm(data)
}

// Принимает значение QR (R-009619 / Z-009619) или просто номер (009619 — берётся последний заказ с таким номером)
export async function findOrderByNumber(text: string) {
  const t = text.trim()
  const m = /^([RZ])-(.+)$/i.exec(t)
  let q = supabase.from('orders').select('id,number').eq('number', m ? m[2] : t)
  if (m) q = q.eq('type', m[1].toUpperCase() === 'R' ? 'repair' : 'custom')
  const { data, error } = await q.order('created_at', { ascending: false }).limit(1)
  if (error) throw error
  return (data?.[0] ?? null) as { id: string; number: string } | null
}

export async function listHistory(orderId: string) {
  const { data, error } = await supabase
    .from('order_history').select('*').eq('order_id', orderId).order('created_at', { ascending: true })
  if (error) throw error
  return data as HistoryRow[]
}

export async function listComments(orderId: string) {
  const { data, error } = await supabase
    .from('order_comments').select('*').eq('order_id', orderId).order('created_at', { ascending: true })
  if (error) throw error
  return data as OrderComment[]
}

export async function addComment(orderId: string, text: string) {
  const { error } = await supabase.from('order_comments').insert({ order_id: orderId, text })
  if (error) throw error
}

export async function deleteComment(id: string) {
  const { error } = await supabase.from('order_comments').delete().eq('id', id)
  if (error) throw error
}

export async function changeStatus(orderId: string, status: OrderStatus, employeeId: string | null) {
  const { error } = await supabase.rpc('change_order_status', {
    p_order_id: orderId, p_status: status, p_employee_id: employeeId,
  })
  if (error) throw error
}

export async function getPassport(orderId: string): Promise<Passport> {
  const { data, error } = await supabase.rpc('get_passport', { p_order_id: orderId })
  if (error) throw error
  const row = (data as Passport[] | null)?.[0]
  return row ?? { series: null, number: null }
}

export async function markPbPrinted(ids: string[]) {
  const { error } = await supabase.from('orders').update({ pb_printed_at: new Date().toISOString() }).in('id', ids)
  if (error) throw error
}

export async function uploadSketch(file: File): Promise<string> {
  const blob = await compressImage(file)
  const path = `sketches/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from('orders').upload(path, blob, { contentType: 'image/jpeg' })
  if (error) throw error
  return path
}

export async function getSketchUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from('orders').createSignedUrl(path, 3600)
  if (error) return null
  return data.signedUrl
}

export async function getStats() {
  const { data, error } = await supabase.from('orders').select('status,due_date').in('status', ['in_progress', 'ready'])
  if (error) throw error
  const today = todayISO()
  let inProgress = 0, ready = 0, overdue = 0
  for (const r of data ?? []) {
    if (r.status === 'ready') ready++
    else {
      inProgress++
      if (r.due_date && r.due_date < today) overdue++
    }
  }
  return { inProgress, ready, overdue }
}
