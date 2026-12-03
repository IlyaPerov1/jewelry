import { changeStatus, completeOrder } from '../api/orders'
import { sendReadySms } from './sms'
import type { Order, OrderMaterial, OrderStatus, OrderWork } from '../types/db'
import { orderLabel } from './format'

/** Смена статуса, кроме «Готов» (для «Готов» есть markReady с заполнением граф выдачи) */
export async function applyStatus(o: Order, status: Exclude<OrderStatus, 'ready'>) {
  await changeStatus(o, status, o.employee_id)
}

/** «Готов»: сохраняет графы «Выдано заказчику» и «Израсходовано», ставит статус, шлёт SMS-заглушку */
export async function markReady(o: Order, materials: OrderMaterial[], works: OrderWork[], requestId: string) {
  await completeOrder(o, materials, works, requestId)
  // The SMS helper is still a local placeholder. Avoid an extra network request after
  // the order has already been saved; a real SMS integration can load settings separately.
  sendReadySms(o.phone, orderLabel(o), 'Ваш заказ №{number} готов.')
}
