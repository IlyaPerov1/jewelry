import Qr from '../Qr'
import { dateRu, itemsTotal, qrValue, rublesInWords } from '../../lib/format'
import type { Order, Passport } from '../../types/db'
import { activeWorkshop } from '../../api/workshops'
import MessengerIcons from './MessengerIcons'

interface Props {
  order: Order
  passport?: Passport | null // паспорт на бланке БО-10 не печатается; параметр оставлен для совместимости
  employeeName: string
  label: string // «Экземпляр заказчика» / «Экземпляр мастерской» / «Экземпляр пробирной палаты»
  sketchUrl?: string | null
  single?: boolean
}

function Line({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="b10-line">
      <span className="b10-lab">{label}</span>
      <span className="b10-fill">{value}</span>
    </div>
  )
}

/** Форма БО-10 ДМ «Наряд-заказ» (письмо Минфина России от 20.04.95 № 16-00-30-33). Альбомный A4.
 *  Комментарии к заказу в печать не попадают. */
export default function PrintOrderBO10({ order, employeeName, label, sketchUrl, single }: Props) {
  const workshopAddress = activeWorkshop()?.address || 'г. Брянск, ул. Емлютина, 37'
  const materials = order.order_materials ?? []
  const works = order.order_works ?? []
  const total = itemsTotal(works)
  const pbDecision = order.pb_decision ?? (order.requires_pb ? 'required' : 'none')
  const mRows = Array.from({ length: Math.max(4, materials.length) }, (_, i) => materials[i])
  const wRows = Array.from({ length: Math.max(4, works.length) }, (_, i) => works[i])
  const n = (v: number | null | undefined) => (v == null ? '' : v)

  return (
    <div className={`bo bo10 bo-page bo-landscape ${single ? 'bo-single' : ''}`}>
      <div className="b10-head">
        <div className="b10-left">
          <div className="b10-req">
            <b style={{ fontSize: '12pt' }}>ИП Перов Илья Андреевич</b>
            <div>ИНН 325003569395, ОГРН 313325611600139</div>
            <div>{workshopAddress}</div>
            <div>Тел.: 8 (910) 337-65-51 <MessengerIcons /></div>
          </div>
          <Line label={`Актуальная цена металла на ${dateRu(order.created_at)}:`} value={order.metal_price} />
          <div className="b10-title">
            <span>НАРЯД-ЗАКАЗ {order.number ? <>№ {order.number}</> : <b>Б/Н</b>}</span>
            <Qr value={qrValue(order)} size={52} />
          </div>
          <Line label="Заказчик" value={order.customer_name} />
          <Line label="Адрес" value={order.address} />
          <Line label="Телефон" value={order.phone} />
        </div>

        <div className="b10-right">
          <div className="copy-label">{label}</div>
          <div className="b10-approved">
            Утверждено Минфином России
            <br />
            письмо от 20.04.95г. № 16-00-30-33
          </div>
          <table className="b10-meta">
            <tbody>
              <tr><td>Форма <b>БО-10</b> по ОКУД</td><td><b>0790028</b></td></tr>
              <tr><td>Подразделение</td><td>{order.division}</td></tr>
              <tr><td>Код услуги</td><td>{order.service_code}</td></tr>
              <tr><td>Дата приема заказа</td><td>{dateRu(order.created_at)}</td></tr>
              <tr><td>Дата опробирования</td><td>{dateRu(order.sealed_at)}</td></tr>
              {pbDecision !== 'none' && <tr><td>Опробирование</td><td>{pbDecision === 'required' ? 'Пробирная палата' : 'Отказ от опробирования'}</td></tr>}
              <tr><td>Дата выполнения</td><td>{dateRu(order.due_date)}</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <table className="b10-main">
        <colgroup>
          <col style={{ width: '15%' }} />
          <col style={{ width: '18%' }} />
          <col style={{ width: '6%' }} />
          {Array.from({ length: 8 }, (_, i) => <col key={i} style={{ width: '7.6%' }} />)}
        </colgroup>
        <thead>
          <tr>
            <th rowSpan={4}>Наименование металла и камней</th>
            <th rowSpan={4}>Описание ценностей и дефектов</th>
            <th rowSpan={4}>Проба</th>
            <th colSpan={8}>Вес в граммах</th>
          </tr>
          <tr>
            <th colSpan={3}>Принято от заказчика</th>
            <th colSpan={3}>Выдано заказчику</th>
            <th colSpan={2}>Израсходовано материала</th>
          </tr>
          <tr>
            <th colSpan={2}>Металла</th>
            <th rowSpan={2}>Камней</th>
            <th colSpan={2}>Готовых изделий</th>
            <th rowSpan={2}>Остатки металла</th>
            <th rowSpan={2}>На изделие</th>
            <th rowSpan={2}>Потери</th>
          </tr>
          <tr>
            <th>Фактич. (лигатурн.)</th>
            <th>В пересчете на пробу</th>
            <th>С камнем</th>
            <th>Без камня</th>
          </tr>
        </thead>
        <tbody>
          {mRows.map((m, i) => (
            <tr key={i} className="b10-row">
              <td>{m?.name}</td>
              <td>{m?.description}</td>
              <td style={{ textAlign: 'center' }}>{m?.proba}</td>
              <td className="num">{n(m?.weight_actual)}</td>
              <td className="num">{n(m?.weight_converted)}</td>
              <td className="num">{n(m?.stones_weight)}</td>
              <td className="num">{n(m?.issued_with_stone)}</td>
              <td className="num">{n(m?.issued_without_stone)}</td>
              <td className="num">{n(m?.metal_rest)}</td>
              <td className="num">{n(m?.used_on_item)}</td>
              <td className="num">{n(m?.losses)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="b10-bottom">
        <div className="b10-works">
          <table>
            <thead>
              <tr>
                <th style={{ width: '45%' }}>Наименование работ и видов доплат</th>
                <th style={{ width: '17%' }}>Заданная проба</th>
                <th style={{ width: '17%' }}>№ позиции по прейск.</th>
                <th style={{ width: '21%' }}>Стоимость работ</th>
              </tr>
            </thead>
            <tbody>
              {wRows.map((w, i) => (
                <tr key={i} className="b10-row">
                  <td>{w?.name}</td>
                  <td style={{ textAlign: 'center' }}>{w?.proba}</td>
                  <td style={{ textAlign: 'center' }}>{w?.price_list_no}</td>
                  <td className="num">{w && w.price ? w.price.toFixed(2) : ''}</td>
                </tr>
              ))}
              <tr>
                <td colSpan={3} className="b10-total-lab">ИТОГО</td>
                <td className="num"><b>{total.toFixed(2)}</b></td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="b10-mid">
          <div className="b10-mid-title">Перечисленные ценности и деньги</div>
          <div className="b10-fill b10-tall">{order.prepayment > 0 ? rublesInWords(order.prepayment) : 'Не оплачено'}</div>
          <div className="b10-cap">сумма прописью</div>
          <Line label="Получил" value={employeeName} />
          <div className="b10-cap" style={{ paddingLeft: '18mm' }}>приемщик</div>
          <div className="b10-agree">{pbDecision === 'refused' ? 'От опробирования отказался, с условиями согласен' : 'Со стоимостью работ и условиями выполнения заказа согласен'}</div>
          <div className="b10-fill b10-tall"></div>
          <div className="b10-cap">заказчик</div>
        </div>

        <div className="b10-sketch">
          <b>Эскиз</b>
          {sketchUrl ? <img src={sketchUrl} alt="Эскиз" /> : null}
        </div>
      </div>
    </div>
  )
}
