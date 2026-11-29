export type OrderType = 'repair' | 'custom'
export type OrderStatus = 'in_progress' | 'ready' | 'issued' | 'refused'

export interface Employee { id: string; name: string; deleted_at: string | null }

export interface OrderItem {
  id?: string
  order_id?: string
  name: string
  work_type: string | null
  proba: string | null
  weight: number | null
  price: number
}

export interface Order {
  id: string
  number: string
  type: OrderType
  customer_name: string
  phone: string
  employee_id: string | null
  requires_pb: boolean
  status: OrderStatus
  sketch_type: 'photo' | 'blank' | null
  sketch_path: string | null
  prepayment: number
  due_date: string | null
  pb_printed_at: string | null
  created_at: string
  order_items?: OrderItem[]
}

export interface HistoryRow {
  id: string
  status_from: string | null
  status_to: OrderStatus
  employee_id: string | null
  created_at: string
}

export interface Passport { series: string | null; number: string | null }

export const STATUS_LABEL: Record<OrderStatus, string> = {
  in_progress: 'В работе',
  ready: 'Готов',
  issued: 'Выдан',
  refused: 'Отказ',
}
export const TYPE_LABEL: Record<OrderType, string> = {
  repair: 'Ремонт',
  custom: 'Изготовление',
}
