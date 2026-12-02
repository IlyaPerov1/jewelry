import { changeStatus, completeOrder } from '../api/orders'
import { getSettings } from '../api/settings'
import { sendReadySms } from './sms'
import type { Order, OrderMaterial, OrderStatus } from '../types/db'
import { orderLabel } from './format'

/** Смена статуса, кроме «Готов» (для «Готов» есть markReady с заполнением граф выдачи) */
export async function applyStatus(o: Order, status: Exclude<OrderStatus, 'ready'>) {
  await changeStatus(o.id, status, o.employee_id)
}

/** «Готов»: сохраняет графы «Выдано заказчику» и «Израсходовано», ставит статус, шлёт SMS-заглушку */
export async function markReady(o: Order, materials: OrderMaterial[]) {
  await completeOrder(o.id, materials)
  const s = await getSettings().catch(() => ({} as Record<string, unknown>))
  sendReadySms(o.phone, orderLabel(o), String(s.sms_template ?? ''))
}
