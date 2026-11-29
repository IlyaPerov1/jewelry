import Qr from '../Qr'
import Requisites from './Requisites'
import { dateRu, itemsTotal, money } from '../../lib/format'
import type { Order } from '../../types/db'

const LABELS = ['Экземпляр заказчика', 'Экземпляр мастерской']

/** Форма БО-3 (ремонт): 2 экземпляра на одном листе A4 */
export default function PrintReceiptBO3({ order, employeeName }: { order: Order; employeeName: string }) {
  const items = order.order_items ?? []
  const total = itemsTotal(items)
  return (
    <div className="bo bo-page">
      {LABELS.map((label) => (
        <div className="bo-half" key={label}>
          <div className="copy-label">{label}</div>
          <Requisites />
          <div style={{ textAlign: 'center', margin: '3mm 0', fontWeight: 'bold' }}>
            КВИТАНЦИЯ № {order.number}
            <div style={{ fontWeight: 'normal' }}>на приём ювелирных изделий в ремонт (форма БО-3)</div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '2mm' }}>
            <div>
              <div>Дата приёма: {dateRu(order.created_at)}</div>
              <div>Заказчик: <b>{order.customer_name}</b>, тел. {order.phone}</div>
              <div>Срок готовности: {dateRu(order.due_date)}</div>
            </div>
            <Qr value={order.number} size={64} />
          </div>
          <table>
            <thead>
              <tr><th>№</th><th>Наименование изделия</th><th>Вид работы</th><th>Проба</th><th>Вес, г</th><th>Цена, ₽</th></tr>
            </thead>
            <tbody>
              {items.map((it, i) => (
                <tr key={i}>
                  <td style={{ textAlign: 'center' }}>{i + 1}</td>
                  <td>{it.name}</td>
                  <td>{it.work_type}</td>
                  <td style={{ textAlign: 'center' }}>{it.proba}</td>
                  <td className="num">{it.weight ?? ''}</td>
                  <td className="num">{(it.price || 0).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ marginTop: '2mm', textAlign: 'right' }}>
            Итого: <b>{money(total)}</b> &nbsp; Предоплата: <b>{money(order.prepayment)}</b> &nbsp; К доплате:{' '}
            <b>{money(Math.max(0, total - order.prepayment))}</b>
          </div>
          <div className="sign">
            <div>Принял: {employeeName} (подпись)</div>
            <div>Заказчик (подпись)</div>
          </div>
        </div>
      ))}
    </div>
  )
}
