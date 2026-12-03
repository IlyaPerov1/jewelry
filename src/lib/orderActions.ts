import { changeStatus, completeOrder } from '../api/orders'
import type { Order, OrderMaterial, OrderStatus, OrderWork } from '../types/db'

/** Смена статуса, кроме «Готов» (для «Готов» есть markReady с заполнением граф выдачи) */
export async function applyStatus(o: Order, status: Exclude<OrderStatus, 'ready'>) {
  await changeStatus(o, status, o.employee_id)
}

/** «Готов»: сохраняет графы «Выдано заказчику» и «Израсходовано» и ставит статус. */
export async function markReady(o: Order, materials: OrderMaterial[], works: OrderWork[], requestId: string) {
  await completeOrder(o, materials, works, requestId)
}
