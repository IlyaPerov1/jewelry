import { currentWorkshopId, supabase } from './supabase'
import { compressImage } from '../lib/image'
import { todayISO } from '../lib/format'
import type {
  HistoryRow, Order, OrderComment, OrderMaterial, OrderStatus, OrderType, OrderWork, Passport,
} from '../types/db'

// Паспортные колонки закрыты от чтения, поэтому "select *" использовать нельзя.
const ORDER_COLS =
  'id,revision,number,type,customer_name,phone,address,division,service_code,metal_price,employee_id,requires_pb,pb_decision,status,sketch_type,sketch_path,prepayment,due_date,pb_printed_at,created_at,issued_at,sealed_at'
const WITH_ROWS = `${ORDER_COLS},order_materials(*),order_works(*)`
// Archive and active lists only show these fields. Avoid downloading every detail column and
// every material/work field for as many as 300 rows, especially on slow or VPN connections.
const ORDER_LIST_COLS =
  'id,revision,number,type,customer_name,phone,employee_id,requires_pb,pb_decision,status,sketch_path,prepayment,due_date,created_at,order_materials(name),order_works(name,price)'
// Reusing recently loaded data makes back-and-forth navigation usable on a slow VPN.
// Every local order mutation invalidates both caches below.
const ORDER_LIST_CACHE_MS = 30_000
const ORDER_DETAIL_CACHE_MS = 30_000
const orderListCache = new Map<string, { loadedAt: number; orders: Order[] }>()
const orderListRequests = new Map<string, Promise<Order[]>>()
const orderDetailCache = new Map<string, { loadedAt: number; order: Order }>()
const statusRequestIds = new Map<string, string>()
let cacheGeneration = 0

export const ORDERS_CHANGED_EVENT = 'yuvelirika:orders-changed'

export function invalidateOrderCaches() {
  cacheGeneration += 1
  orderListCache.clear()
  orderListRequests.clear()
  orderDetailCache.clear()
}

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
  pb_decision: 'none' | 'required' | 'refused'
  sketch_type: 'photo' | 'blank'
  sketch_path: string | null
  prepayment: number
  due_date: string
  passport_series?: string // если ключа нет — паспорт не меняется
  passport_number?: string
  passport_data?: Passport
  issued_at?: string | null
  sealed_at?: string | null
  created_at?: string
  status?: OrderStatus
  revision?: number
}

export async function createOrder(
  order: OrderInput & { type: OrderType },
  materials: OrderMaterial[],
  works: OrderWork[],
  comment: string,
  requestId: string,
) {
  const { data, error } = await supabase.rpc('create_order_v2', {
    p_order: { ...order, workshop_id: currentWorkshopId() }, p_materials: materials, p_works: works,
    p_comment: comment || null, p_request_id: requestId,
  })
  if (error) throw error
  invalidateOrderCaches()
  return data as { id: string; number: string | null }
}

export async function updateOrder(id: string, order: OrderInput, materials: OrderMaterial[], works: OrderWork[], requestId: string) {
  if (order.revision == null) throw new Error('Не удалось проверить версию заказа. Закройте форму и откройте заказ заново.')
  const { error } = await supabase.rpc('save_order_v2', {
    p_order_id: id, p_workshop_id: currentWorkshopId(), p_expected_revision: order.revision,
    p_request_id: requestId, p_order: order, p_materials: materials, p_works: works,
  })
  if (error) throw error
  invalidateOrderCaches()
}

export async function setWorks(id: string, works: OrderWork[]) {
  const { error } = await supabase.rpc('set_works', { p_order_id: id, p_works: works })
  if (error) throw error
  invalidateOrderCaches()
}

export async function completeOrder(order: Order, materials: OrderMaterial[], works: OrderWork[], requestId: string) {
  const { error } = await supabase.rpc('complete_order_v2', {
    p_order_id: order.id, p_workshop_id: currentWorkshopId(), p_expected_revision: order.revision,
    p_request_id: requestId, p_materials: materials, p_works: works,
  })
  if (error) throw error
  invalidateOrderCaches()
}

export async function listOrders(o: { statuses: OrderStatus[]; search?: string; type?: OrderType | '' }): Promise<Order[]> {
  const cacheKey = JSON.stringify({ workshopId: currentWorkshopId(), statuses: o.statuses, search: o.search ?? '', type: o.type ?? '' })
  const cached = orderListCache.get(cacheKey)
  if (cached && Date.now() - cached.loadedAt < ORDER_LIST_CACHE_MS) return cached.orders
  const pending = orderListRequests.get(cacheKey)
  if (pending) return pending

  const generation = cacheGeneration
  const request: Promise<Order[]> = (async () => {
  let q = supabase
    .from('orders')
    .select(ORDER_LIST_COLS)
    .eq('workshop_id', currentWorkshopId()).in('status', o.statuses)
    .limit(300)
  const archive = o.statuses.every((status) => status === 'issued' || status === 'refused')
  if (archive) {
    q = q.order('number', { ascending: true, nullsFirst: false }).order('created_at', { ascending: false })
  } else {
    q = q.order('created_at', { ascending: false })
  }
  if (o.type) q = q.eq('type', o.type)
  const s = (o.search ?? '').replace(/[,()%*\\]/g, ' ').trim()
  if (s) q = q.or(`customer_name.ilike.%${s}%,phone.ilike.%${s}%,number.ilike.%${s}%`)
  const { data, error } = await q
  if (error) throw error
    const orders = (data ?? []).map(norm)
    if (generation !== cacheGeneration) return listOrders(o)
    orderListCache.set(cacheKey, { loadedAt: Date.now(), orders })
    return orders
  })()
  orderListRequests.set(cacheKey, request)
  try { return await request }
  finally { if (orderListRequests.get(cacheKey) === request) orderListRequests.delete(cacheKey) }
}

export async function listPbBatch(includePrinted: boolean) {
  let q = supabase
    .from('orders')
    .select(WITH_ROWS)
    .eq('workshop_id', currentWorkshopId()).in('type', ['custom', 'unnumbered'])
    .eq('requires_pb', true)
    .neq('status', 'refused')
    .order('created_at', { ascending: true })
  if (!includePrinted) q = q.is('pb_printed_at', null)
  const { data, error } = await q
  if (error) throw error
  return (data ?? []).map(norm)
}

export async function getOrder(id: string) {
  const workshopId = currentWorkshopId()
  const cacheKey = `${workshopId}:${id}`
  const cached = orderDetailCache.get(cacheKey)
  if (cached && Date.now() - cached.loadedAt < ORDER_DETAIL_CACHE_MS) return cached.order
  const generation = cacheGeneration
  const { data, error } = await supabase.from('orders').select(WITH_ROWS).eq('workshop_id', workshopId).eq('id', id).single()
  if (error) throw error
  if (generation !== cacheGeneration) return getOrder(id)
  const order = norm(data)
  orderDetailCache.set(cacheKey, { loadedAt: Date.now(), order })
  return order
}

// Принимает значение QR (R-009619 / Z-009619) или просто номер (009619 — берётся последний заказ с таким номером)
export async function findOrderByNumber(text: string) {
  const t = text.trim()
  const m = /^([RZN])-(.+)$/i.exec(t)
  let q = supabase.from('orders').select('id,number').eq('workshop_id', currentWorkshopId())
  if (m?.[1].toUpperCase() === 'N') q = q.eq('id', m[2]).eq('type', 'unnumbered')
  else q = q.eq('number', m ? m[2] : t)
  if (m && m[1].toUpperCase() !== 'N') q = q.eq('type', m[1].toUpperCase() === 'R' ? 'repair' : 'custom')
  const { data, error } = await q.order('created_at', { ascending: false }).limit(1)
  if (error) throw error
  return (data?.[0] ?? null) as { id: string; number: string | null } | null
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
  return Promise.all((data ?? []).map(async (row: { id: string; order_id: string; text: string; created_at: string }) => {
    let text = row.text as string
    let paths: string[] = []
    const marker = '__YUVELIRIKA_COMMENT_V1__:'
    if (text.startsWith(marker)) {
      try {
        const payload = JSON.parse(text.slice(marker.length)) as { text?: string; images?: string[] }
        text = payload.text ?? ''
        paths = Array.isArray(payload.images) ? payload.images : []
      } catch {
        // Show malformed legacy data as plain text rather than hiding it.
      }
    }
    const images = await Promise.all(paths.map(async (path) => {
      const { data: signed } = await supabase.storage.from('orders').createSignedUrl(path, 3600)
      return { path, url: signed?.signedUrl ?? null }
    }))
    return { ...row, text, images } as OrderComment
  }))
}

export async function addComment(orderId: string, text: string, files: File[] = []) {
  if (files.length > 5) throw new Error('Можно прикрепить не больше 5 фото')
  const uploaded: string[] = []
  try {
    for (const file of files) {
      if (!file.type.startsWith('image/')) throw new Error('К комментарию можно прикреплять только фотографии')
      if (file.size > 20 * 1024 * 1024) throw new Error('Размер одного фото не должен превышать 20 МБ')
      const blob = await compressImage(file)
      const contentType = blob.type || file.type || 'application/octet-stream'
      const extension = contentType.split('/')[1]?.replace(/[^a-z0-9]/gi, '') || 'image'
      const path = `comments/${orderId}/${crypto.randomUUID()}.${extension}`
      const { error } = await supabase.storage.from('orders').upload(path, blob, { contentType })
      if (error) throw error
      uploaded.push(path)
    }
    const marker = '__YUVELIRIKA_COMMENT_V1__:'
    const storedText = uploaded.length
      ? `${marker}${JSON.stringify({ text, images: uploaded })}`
      : text
    const { error } = await supabase.from('order_comments').insert({ order_id: orderId, text: storedText })
    if (error) throw error
  } catch (error) {
    if (uploaded.length) await supabase.storage.from('orders').remove(uploaded).catch(() => undefined)
    throw error
  }
}

export async function deleteComment(id: string, images: { path: string }[] = []) {
  const { error } = await supabase.from('order_comments').delete().eq('id', id)
  if (error) throw error
  if (images.length) await supabase.storage.from('orders').remove(images.map((image) => image.path)).catch(() => undefined)
}

export async function changeStatus(order: Order, status: OrderStatus, employeeId: string | null) {
  const requestKey = `${order.id}:${order.revision}:${status}`
  let requestId = statusRequestIds.get(requestKey)
  if (!requestId) {
    requestId = crypto.randomUUID()
    statusRequestIds.set(requestKey, requestId)
    if (statusRequestIds.size > 200) statusRequestIds.delete(statusRequestIds.keys().next().value as string)
  }
  const { error } = await supabase.rpc('change_order_status_v2', {
    p_order_id: order.id, p_workshop_id: currentWorkshopId(), p_expected_revision: order.revision,
    p_request_id: requestId, p_status: status, p_employee_id: employeeId,
  })
  if (error) throw error
  statusRequestIds.delete(requestKey)
  invalidateOrderCaches()
}

export async function getPassport(orderId: string): Promise<Passport> {
  const { data, error } = await supabase.rpc('get_passport', { p_order_id: orderId })
  if (error) throw error
  const row = (data as Passport[] | null)?.[0]
  return row ?? { series: null, number: null, issued_by: null, department_code: null, issue_date: null, birth_date: null, birth_place: null, gender: null, registration_address: null, registration_date: null }
}

export async function savePassport(orderId: string, passport: Passport) {
  const { error } = await supabase.rpc('set_passport_data', { p_order_id: orderId, p_data: passport })
  if (error) throw error
}

export async function deleteArchivedOrder(id: string, sketchPath: string | null) {
  const { error } = await supabase.rpc('delete_archived_order', { p_order_id: id, p_workshop_id: currentWorkshopId() })
  if (error) throw error
  if (sketchPath) await supabase.storage.from('orders').remove([sketchPath]).catch(() => undefined)
  invalidateOrderCaches()
}

export async function markPbPrinted(ids: string[]) {
  const { error } = await supabase.from('orders').update({ pb_printed_at: new Date().toISOString() }).eq('workshop_id', currentWorkshopId()).in('id', ids)
  if (error) throw error
  invalidateOrderCaches()
}


export async function uploadSketch(file: File, path = `sketches/${crypto.randomUUID()}.jpg`): Promise<string> {
  const blob = await compressImage(file)
  const { error } = await supabase.storage.from('orders').upload(path, blob, { contentType: 'image/jpeg', upsert: true })
  if (error) throw error
  return path
}

export async function getSketchUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from('orders').createSignedUrl(path, 3600)
  if (error) return null
  return data.signedUrl
}

export async function getStats() {
  const { data, error } = await supabase.from('orders').select('status,due_date').eq('workshop_id', currentWorkshopId()).in('status', ['in_progress', 'ready'])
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
