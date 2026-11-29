import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getOrder, getPassport, getSketchUrl, listHistory } from '../api/orders'
import { listEmployees } from '../api/employees'
import { applyStatus } from '../lib/orderActions'
import { useIsMobile } from '../hooks/useIsMobile'
import { dateRu, dateTimeRu, itemsTotal, money } from '../lib/format'
import { STATUS_LABEL, TYPE_LABEL, type Employee, type HistoryRow, type Order, type OrderStatus, type Passport } from '../types/db'
import StatusBadge from '../components/StatusBadge'
import Qr from '../components/Qr'
import PrintReceiptBO3 from '../components/print/PrintReceiptBO3'
import PrintOrderBO10 from '../components/print/PrintOrderBO10'

export default function OrderPage() {
  const { id } = useParams()
  const mobile = useIsMobile()
  const [order, setOrder] = useState<Order | null>(null)
  const [employees, setEmployees] = useState<Employee[]>([])
  const [history, setHistory] = useState<HistoryRow[]>([])
  const [passport, setPassport] = useState<Passport | null>(null)
  const [sketchUrl, setSketchUrl] = useState<string | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!id) return
    try {
      const o = await getOrder(id)
      setOrder(o)
      const [emps, hist] = await Promise.all([listEmployees(true), listHistory(id)])
      setEmployees(emps)
      setHistory(hist)
      if (o.sketch_path) setSketchUrl(await getSketchUrl(o.sketch_path))
      if (!mobile) setPassport(await getPassport(id).catch(() => null))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось загрузить заказ')
    }
  }, [id, mobile])

  useEffect(() => { load() }, [load])

  async function change(s: OrderStatus) {
    if (!order) return
    if (s === 'refused' && !window.confirm('Отметить заказ как «Отказ»?')) return
    try {
      await applyStatus(order, s)
      load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось сменить статус')
    }
  }

  if (error) return <p className="rounded-md bg-danger-soft p-3 text-danger">{error}</p>
  if (!order) return <p className="text-ink-soft">Загрузка…</p>

  const empName = (eid: string | null) => employees.find((e) => e.id === eid)?.name ?? '—'
  const items = order.order_items ?? []
  const total = itemsTotal(items)
  const labels = order.requires_pb
    ? ['Экземпляр заказчика', 'Экземпляр мастерской', 'Экземпляр пробирной палаты']
    : ['Экземпляр заказчика', 'Экземпляр мастерской']

  return (
    <>
      <div className="print:hidden space-y-4">
        <Link to="/active" className="text-sm text-ink-soft hover:text-ink">← К списку</Link>

        <div className="card flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold">{order.number}</h1>
              <StatusBadge status={order.status} />
              {order.requires_pb && <span className="text-sm font-semibold text-brass">Требуется пробирная палата</span>}
            </div>
            <div className="mt-1 text-ink-soft">{TYPE_LABEL[order.type]} · принят {dateRu(order.created_at)} · срок {dateRu(order.due_date)}</div>
            <div className="mt-3 text-lg font-semibold">{order.customer_name}</div>
            <div>{order.phone}</div>
            {!mobile && passport && (passport.series || passport.number) && (
              <div className="text-sm text-ink-soft">Паспорт: {passport.series} {passport.number}</div>
            )}
            <div className="mt-1 text-sm text-ink-soft">Ответственный: {empName(order.employee_id)}</div>
          </div>
          <Qr value={order.number} size={112} />
        </div>

        <div className="card">
          <h2 className="h-section">Изделия</h2>
          <div className="space-y-2">
            {items.map((it, i) => (
              <div key={i} className="flex justify-between gap-3 border-b border-ink/10 pb-2 last:border-0">
                <div>
                  <div className="font-medium">{it.name}</div>
                  <div className="text-sm text-ink-soft">
                    {[it.work_type, it.proba && `проба ${it.proba}`, it.weight != null && `${it.weight} г`].filter(Boolean).join(' · ')}
                  </div>
                </div>
                <div className="whitespace-nowrap">{money(it.price)}</div>
              </div>
            ))}
          </div>
          <div className="mt-3 space-y-1 text-right">
            <div>Итого: <b>{money(total)}</b></div>
            <div>Предоплата: {money(order.prepayment)}</div>
            <div>К доплате: <b>{money(Math.max(0, total - order.prepayment))}</b></div>
          </div>
        </div>

        {sketchUrl && (
          <div className="card">
            <h2 className="h-section">Эскиз</h2>
            <img src={sketchUrl} alt="Эскиз" className="max-h-80 rounded-md border border-ink/15" />
          </div>
        )}

        <div className="card">
          <h2 className="h-section">Статус</h2>
          <div className="flex flex-wrap gap-2">
            {order.status === 'in_progress' && <button className="btn-primary" onClick={() => change('ready')}>Готов</button>}
            {order.status === 'ready' && <button className="btn-primary" onClick={() => change('issued')}>Выдан</button>}
            {(order.status === 'in_progress' || order.status === 'ready') && (
              <button className="btn-danger" onClick={() => change('refused')}>Отказ</button>
            )}
            {(order.status === 'issued' || order.status === 'refused' || order.status === 'ready') && (
              <button className="btn-ghost" onClick={() => change('in_progress')}>Вернуть в работу</button>
            )}
            {!mobile && (
              <button className="btn-brass" onClick={() => window.print()}>
                Печать ({order.type === 'repair' ? 'БО-3, 2 экз.' : `БО-10 ДМ, ${labels.length} экз.`})
              </button>
            )}
          </div>
        </div>

        <div className="card">
          <h2 className="h-section">История</h2>
          <ul className="space-y-1 text-sm">
            {history.map((h) => (
              <li key={h.id}>
                {dateTimeRu(h.created_at)} — {h.status_from ? `${STATUS_LABEL[h.status_from as OrderStatus]} → ` : ''}
                <b>{STATUS_LABEL[h.status_to]}</b>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Печатная часть: видна только при печати, только на ПК */}
      {!mobile && (
        <div className="hidden print:block">
          {order.type === 'repair' ? (
            <PrintReceiptBO3 order={order} employeeName={empName(order.employee_id)} />
          ) : (
            labels.map((label) => (
              <PrintOrderBO10
                key={label}
                order={order}
                passport={passport}
                employeeName={empName(order.employee_id)}
                label={label}
                sketchUrl={sketchUrl}
              />
            ))
          )}
        </div>
      )}
    </>
  )
}
