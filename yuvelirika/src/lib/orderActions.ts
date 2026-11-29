import { changeStatus } from '../api/orders'
import { getSettings } from '../api/settings'
import { sendReadySms } from './sms'
import type { Order, OrderStatus } from '../types/db'

export async function applyStatus(o: Order, status: OrderStatus) {
  await changeStatus(o.id, status, o.employee_id)
  if (status === 'ready') {
    const s = await getSettings().catch(() => ({} as Record<string, unknown>))
    sendReadySms(o.phone, o.number, String(s.sms_template ?? ''))
  }
}
