export type OrderType = 'repair' | 'custom' | 'unnumbered'
export type OrderStatus = 'in_progress' | 'ready' | 'issued' | 'refused'

export interface Employee { id: string; name: string; deleted_at: string | null }

// Строка верхней таблицы бланка: металл и камни
export interface OrderMaterial {
  id?: string
  pos?: number
  name: string
  description: string | null
  proba: string | null
  weight_actual: number | null      // принято: металла, фактич. (лигатурн.)
  weight_converted: number | null   // принято: металла, в пересчёте на пробу
  stones_weight: number | null      // принято: камней
  issued_with_stone: number | null  // выдано: готовых изделий с камнем
  issued_without_stone: number | null // выдано: готовых изделий без камня
  metal_rest: number | null         // выдано: остатки металла
  used_on_item: number | null       // израсходовано на изделие
  losses: number | null             // потери
}

// Строка нижней таблицы бланка: работы и их стоимость
export interface OrderWork {
  id?: string
  pos?: number
  name: string
  proba: string | null
  price_list_no: string | null
  price: number
  weight?: number | null       // БО-3: вес
  used_weight?: number | null  // БО-3: израсходовано металла, вес
  used_sum?: number | null     // БО-3: израсходовано металла, сумма
}

export interface OrderComment {
  id: string
  order_id: string
  text: string
  created_at: string
  images?: { path: string; url: string | null }[]
}

export interface Order {
  id: string
  revision: number
  number: string | null
  type: OrderType
  customer_name: string
  phone: string
  address: string | null
  division: string | null
  service_code: string | null
  metal_price: string | null
  employee_id: string | null
  requires_pb: boolean
  pb_decision: 'none' | 'required' | 'refused' | null
  status: OrderStatus
  sketch_type: 'photo' | 'blank' | null
  sketch_path: string | null
  prepayment: number
  due_date: string | null
  pb_printed_at: string | null
  created_at: string
  issued_at: string | null
  sealed_at: string | null
  order_materials?: OrderMaterial[]
  order_works?: OrderWork[]
}

export interface HistoryRow {
  id: string
  status_from: string | null
  status_to: OrderStatus
  employee_id: string | null
  created_at: string
}

export interface Passport {
  series: string | null; number: string | null; issued_by: string | null
  department_code: string | null; issue_date: string | null; birth_date: string | null
  birth_place: string | null; gender: string | null
  registration_address: string | null; registration_date: string | null
}

export const STATUS_LABEL: Record<OrderStatus, string> = {
  in_progress: 'В работе',
  ready: 'Готов',
  issued: 'Выдан',
  refused: 'Отказ',
}
export const TYPE_LABEL: Record<OrderType, string> = {
  repair: 'Ремонт',
  custom: 'Изготовление',
  unnumbered: 'Изготовление Б/Н',
}
