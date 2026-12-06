import Qr from '../Qr'
import { dateRu, itemsTotal, qrValue, rublesInWords } from '../../lib/format'
import type { Order } from '../../types/db'
import { activeWorkshop } from '../../api/workshops'
import MessengerIcons from './MessengerIcons'

const COPIES = ['Экземпляр заказчика', 'Экземпляр мастерской']
const n = (v: number | null | undefined) => (v == null ? '' : v)
function copyLabel(copy: string, index: number) {
  if (copy.includes('заказчика')) return 'Экземпляр 1'
  if (copy.includes('мастерской')) return 'Экземпляр 2'
  return `Экземпляр ${index + 1}`
}
const CONSENT =
  'Даю свое согласие на получение рекламно-информационных рассылок посредством SMS-сервисов с возможностью отписаться от нее в любой момент, на передачу данных третьим лицам, поскольку подтверждения наличия такого согласия может потребовать оператор сотовой связи или регулятор, согласие абонента на обработку персональных данных.'

/** Форма БО-3 «Квитанция» (ремонт): каждый выбранный экземпляр на отдельном листе A5 альбомом. */
export default function PrintReceiptBO3({ order, employeeName, copies = COPIES }: { order: Order; employeeName: string; copies?: string[] }) {
  const workshopAddress = activeWorkshop()?.address || 'г. Брянск, ул. Емлютина, 37'
  const works = order.order_works ?? []
  const total = itemsTotal(works)
  const rows = Array.from({ length: Math.max(5, works.length) }, (_, i) => works[i])
  return (
    <div className={`bo bo-page ${copies.length === 1 ? 'bo-single' : ''}`}>
      {copies.map((copy, index) => (
        <div className="bo-half" key={copy} style={{ fontSize: '8.5pt' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div style={{ lineHeight: 1.25 }}>
              <div>ИП Перов Илья Андреевич</div>
              <div>ИНН 325003569395 ОГРН 313325611600139</div>
              <div>Адрес: {workshopAddress}</div>
              <div><b>тел.: 8 (910) 337-65-51</b> <MessengerIcons /></div>
              {order.metal_price && <div>Актуальная цена металла на {dateRu(order.created_at)}: {order.metal_price}</div>}
            </div>
            <div style={{ fontSize: '15pt', fontStyle: 'italic', fontWeight: 'bold', letterSpacing: 1 }}>мастерская Ювелирика</div>
            <div style={{ textAlign: 'right', fontSize: '7.5pt', marginTop: '2mm', fontStyle: 'italic' }}>{copyLabel(copy, index)}</div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', margin: '2mm 0' }}>
            <div>
              <b style={{ fontSize: '12pt' }}>КВИТАНЦИЯ {order.number ? <>№ {order.number}</> : <b>Б/Н</b>}</b>
              <div><b>Серия СР</b></div>
            </div>
            <Qr value={qrValue(order)} size={44} />
            <div style={{ textAlign: 'right' }}>
              <div style={{ textDecoration: 'underline', marginBottom: '1.5mm' }}>Форма БО-3</div>
              <div>Дата приема: <u>&nbsp;{dateRu(order.created_at)}&nbsp;</u></div>
              <div>Опробирование: <u>&nbsp;{dateRu(order.sealed_at)}&nbsp;</u></div>
              <div>Дата выполнения: <u>&nbsp;{dateRu(order.due_date)}&nbsp;</u></div>
            </div>
          </div>

          <div className="b10-line" style={{ fontSize: '10pt', marginTop: 0 }}><span className="b10-lab">Заказчик</span><span className="b10-fill">{order.customer_name}</span></div>
          <div className="b10-line" style={{ fontSize: '10pt' }}><span className="b10-lab">Адрес</span><span className="b10-fill">{order.address}</span></div>
          <div className="b10-line" style={{ fontSize: '10pt', marginBottom: '2mm' }}><span className="b10-lab">Телефон</span><span className="b10-fill">{order.phone}</span></div>

          <table style={{ tableLayout: 'fixed' }}>
            <colgroup>
              <col style={{ width: '38%' }} /><col style={{ width: '9%' }} /><col style={{ width: '10%' }} /><col style={{ width: '15%' }} />
              <col style={{ width: '11%' }} /><col style={{ width: '17%' }} />
            </colgroup>
            <thead>
              <tr>
                <th rowSpan={2}>Наименование работ, описание ценностей и дефектов</th>
                <th rowSpan={2}>Проба</th><th rowSpan={2}>Вес</th><th rowSpan={2}>Сумма</th>
                <th colSpan={2}>Израсходовано металла</th>
              </tr>
              <tr><th>Вес</th><th>Сумма</th></tr>
            </thead>
            <tbody>
              {rows.map((w, i) => (
                <tr key={i} style={{ height: '5.6mm' }}>
                  <td>{w?.name}</td>
                  <td style={{ textAlign: 'center' }}>{w?.proba}</td>
                  <td className="num">{n(w?.weight)}</td>
                  <td className="num">{w && w.price ? w.price.toFixed(2) : ''}</td>
                  <td className="num">{n(w?.used_weight)}</td>
                  <td className="num">{n(w?.used_sum)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ display: 'flex', justifyContent: 'flex-end', margin: '1mm 0' }}>
            <div style={{ border: '1.2px solid #000', padding: '0.5mm 3mm', fontWeight: 'bold', minWidth: '42mm' }}>
              Итого: {total ? total.toFixed(2) : ''}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '6mm', alignItems: 'flex-start' }}>
            <div style={{ flex: 1, display: 'flex', gap: '2mm', fontSize: '5.8pt', lineHeight: 1.2, textAlign: 'justify' }}>
              <div style={{ width: '5mm', height: '5mm', border: '1.2px solid #000', flex: 'none', marginTop: '1mm' }} />
              <div>{CONSENT}</div>
            </div>
            <div style={{ width: '70mm', fontSize: '8pt', textAlign: 'center' }}>
              <div style={{ borderBottom: '1px solid #000', height: '5mm' }} />
              <div>со стоимостью и условиями выполнения заказа согласен</div>
              <div style={{ borderBottom: '1px solid #000', minHeight: '5mm', marginTop: '1mm' }}>
                {order.prepayment > 0 ? rublesInWords(order.prepayment) : 'Не оплачено'}
              </div>
              <div>деньги в сумме получил</div>
              <div style={{ borderBottom: '1px solid #000', minHeight: '5mm', marginTop: '1mm' }}>{employeeName}</div>
              <div>приемщик</div>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}
