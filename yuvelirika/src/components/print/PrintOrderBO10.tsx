import Qr from '../Qr'
import Requisites from './Requisites'
import { dateRu, itemsTotal, money } from '../../lib/format'
import type { Order, Passport } from '../../types/db'

interface Props {
  order: Order
  passport: Passport | null
  employeeName: string
  label: string // «Экземпляр заказчика» / «Экземпляр мастерской» / «Для ПБ»
  sketchUrl?: string | null
}

/** Форма БО-10 ДМ (изготовление): один экземпляр = одна страница A4 */
export default function PrintOrderBO10({ order, passport, employeeName, label, sketchUrl }: Props) {
  const items = order.order_items ?? []
  const total = itemsTotal(items)
  const passportText = passport && (passport.series || passport.number) ? `${passport.series ?? ''} ${passport.number ?? ''}` : '—'
  return (
    <div className="bo bo-page">
      <div className="copy-label">{label}</div>
      <Requisites />
      <div style={{ textAlign: 'center', margin: '4mm 0', fontWeight: 'bold', fontSize: '12pt' }}>
        ЗАКАЗ № {order.number}
        <div style={{ fontWeight: 'normal', fontSize: '10.5pt' }}>на изготовление ювелирных изделий (форма БО-10 ДМ)</div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '3mm' }}>
        <div>
          <div>Дата приёма заказа: {dateRu(order.created_at)}</div>
          <div>Заказчик: <b>{order.customer_name}</b></div>
          <div>Телефон: {order.phone}</div>
          <div>Паспорт (серия, номер): {passportText}</div>
          <div>Срок готовности: {dateRu(order.due_date)}</div>
          <div>Требуется ПБ: <b>{order.requires_pb ? 'Да' : 'Нет'}</b></div>
        </div>
        <Qr value={order.number} size={72} />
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
      <div style={{ marginTop: '3mm', textAlign: 'right' }}>
        Итого: <b>{money(total)}</b> &nbsp; Предоплата: <b>{money(order.prepayment)}</b> &nbsp; К доплате:{' '}
        <b>{money(Math.max(0, total - order.prepayment))}</b>
      </div>

      <div style={{ margin: '5mm 0 1mm' }}>Эскиз изделия:</div>
      <div className="bo-sketch">{sketchUrl ? <img src={sketchUrl} alt="Эскиз" /> : null}</div>

      <div className="sign">
        <div>Принял: {employeeName} (подпись)</div>
        <div>Заказчик (подпись)</div>
      </div>
    </div>
  )
}
