import Qr from '../Qr'
import Requisites from './Requisites'
import { dateRu, itemsTotal, money } from '../../lib/format'
import type { Order } from '../../types/db'

const LABELS = ['Экземпляр заказчика', 'Экземпляр мастерской']
const n = (v: number | null | undefined) => (v == null ? '' : v)

/** Форма БО-3 (ремонт): 2 экземпляра на одном листе A4. Вёрстка приблизительная — образца бланка пока нет.
 *  Комментарии к заказу в печать не попадают. */
export default function PrintReceiptBO3({ order, employeeName }: { order: Order; employeeName: string }) {
  const materials = order.order_materials ?? []
  const works = order.order_works ?? []
  const total = itemsTotal(works)
  return (
    <div className="bo bo-page">
      {LABELS.map((label) => (
        <div className="bo-half" key={label} style={{ fontSize: '9.5pt' }}>
          <div className="copy-label">{label}</div>
          <Requisites />
          <div style={{ textAlign: 'center', margin: '2mm 0', fontWeight: 'bold' }}>
            КВИТАНЦИЯ № {order.number}
            <div style={{ fontWeight: 'normal' }}>на приём ювелирных изделий в ремонт (форма БО-3)</div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '2mm' }}>
            <div>
              <div>Дата приёма: {dateRu(order.created_at)}, срок готовности: {dateRu(order.due_date)}</div>
              <div>Заказчик: <b>{order.customer_name}</b>, тел. {order.phone}</div>
              {order.address && <div>Адрес: {order.address}</div>}
              {order.metal_price && <div>Актуальная цена металла на {dateRu(order.created_at)}: {order.metal_price}</div>}
            </div>
            <Qr value={order.number} size={56} />
          </div>
          <table>
            <thead>
              <tr><th>№</th><th>Наименование металла и камней</th><th>Описание и дефекты</th><th>Проба</th><th>Вес, г</th></tr>
            </thead>
            <tbody>
              {materials.map((m, i) => (
                <tr key={i}>
                  <td style={{ textAlign: 'center' }}>{i + 1}</td>
                  <td>{m.name}</td>
                  <td>{m.description}</td>
                  <td style={{ textAlign: 'center' }}>{m.proba}</td>
                  <td className="num">{n(m.weight_actual)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <table style={{ marginTop: '2mm' }}>
            <thead>
              <tr><th>Наименование работ</th><th style={{ width: '18%' }}>Стоимость, ₽</th></tr>
            </thead>
            <tbody>
              {works.map((w, i) => (
                <tr key={i}><td>{w.name}</td><td className="num">{(w.price || 0).toFixed(2)}</td></tr>
              ))}
            </tbody>
          </table>
          <div style={{ marginTop: '1.5mm', textAlign: 'right' }}>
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
