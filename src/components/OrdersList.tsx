import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { deleteArchivedOrder, getOrder, listOrders, ORDERS_CHANGED_EVENT } from '../api/orders'
import { applyStatus } from '../lib/orderActions'
import { dateRu, itemsTotal, money, orderLabel, todayISO } from '../lib/format'
import { saveErrorMessage } from '../lib/errors'
import { TYPE_LABEL, type Order, type OrderStatus, type OrderType } from '../types/db'
import StatusBadge from './StatusBadge'
import CompleteDialog from './CompleteDialog'

export default function OrdersList({ mode }: { mode: 'active' | 'archive' }) {
  const [searchParams] = useSearchParams()
  const [orders, setOrders] = useState<Order[]>([])
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [type, setType] = useState<OrderType | ''>('')
  const [status, setStatus] = useState<OrderStatus | ''>(() => {
    const requested = searchParams.get('status')
    return mode === 'active' && (requested === 'in_progress' || requested === 'ready') ? requested : ''
  })
  const overdueOnly = mode === 'active' && searchParams.get('overdue') === '1'
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [completing, setCompleting] = useState<Order | null>(null)
  const [loadingCompletion, setLoadingCompletion] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 300)
    return () => clearTimeout(t)
  }, [search])

  const statuses: OrderStatus[] = status
    ? [status]
    : mode === 'active'
      ? ['in_progress', 'ready']
      : ['issued', 'refused']

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await listOrders({ statuses, search: debounced, type })
      const sorted = mode === 'archive'
        ? [...result].sort((a, b) => {
            if (a.number == null) return b.number == null ? b.created_at.localeCompare(a.created_at) : 1
            if (b.number == null) return -1
            return a.number.localeCompare(b.number, 'ru', { numeric: true }) || b.created_at.localeCompare(a.created_at)
          })
        : result
      setOrders(overdueOnly ? sorted.filter((o) => o.status === 'in_progress' && !!o.due_date && o.due_date < todayISO()) : sorted)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка загрузки')
    } finally {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, status, debounced, type, overdueOnly])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    const changed = () => { void load() }
    window.addEventListener(ORDERS_CHANGED_EVENT, changed)
    return () => window.removeEventListener(ORDERS_CHANGED_EVENT, changed)
  }, [load])

  async function change(o: Order, s: Exclude<OrderStatus, 'ready'>) {
    if (s === 'refused' && !window.confirm(`Отметить заказ ${orderLabel(o)} как «Отказ»?`)) return
    try {
      await applyStatus(o, s)
      load()
    } catch (e) {
      setError(saveErrorMessage(e, 'Не удалось сменить статус'))
    }
  }

  async function startCompleting(order: Order) {
    setLoadingCompletion(true)
    try { setCompleting(await getOrder(order.id)) }
    catch (e) { setError(saveErrorMessage(e, 'Не удалось загрузить заказ')) }
    finally { setLoadingCompletion(false) }
  }

  const today = todayISO()
  const statusOptions: OrderStatus[] = mode === 'active' ? ['in_progress', 'ready'] : ['issued', 'refused']
  const names: Record<OrderStatus, string> = { in_progress: 'В работе', ready: 'Готов', issued: 'Выдан', refused: 'Отказ' }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{overdueOnly ? 'Просроченные заказы' : mode === 'active' ? 'В работе' : 'Архив'}</h1>
      <div className="grid gap-3 md:grid-cols-4">
        <input className="input md:col-span-2" placeholder="Поиск: ФИО, телефон или номер" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="input" value={type} onChange={(e) => setType(e.target.value as OrderType | '')}>
          <option value="">Все типы</option>
          <option value="repair">Ремонт</option>
          <option value="custom">Изготовление</option>
          <option value="unnumbered">Заказ Б/Н</option>
        </select>
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value as OrderStatus | '')}>
          <option value="">Все статусы</option>
          {statusOptions.map((s) => <option key={s} value={s}>{names[s]}</option>)}
        </select>
      </div>

      {error && <p className="rounded-md bg-danger-soft p-3 text-sm text-danger">{error}</p>}
      {loading && <p className="text-ink-soft">Загрузка…</p>}
      {!loading && orders.length === 0 && <p className="text-ink-soft">Заказов нет.</p>}

      <div className="space-y-3">
        {orders.map((o) => {
          const overdue = o.status === 'in_progress' && o.due_date && o.due_date < today
          return (
            <div key={o.id} className="card flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <Link to={`/order/${o.id}`} className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">{orderLabel(o)}</span>
                  <StatusBadge status={o.status} />
                  <span className="text-xs text-ink-soft">{TYPE_LABEL[o.type]}</span>
                  {o.requires_pb && <span className="text-xs font-semibold text-brass">Пробирная палата</span>}
                  {o.pb_decision === 'refused' && <span className="text-xs font-semibold text-ink-soft">Отказ от опробирования</span>}
                  {overdue && <span className="text-xs font-semibold text-danger">Просрочен</span>}
                </div>
                <div className="mt-1 truncate">{o.customer_name} · {o.phone}</div>
                <div className="truncate text-sm text-ink-soft">
                  {(o.order_materials ?? []).map((i) => i.name).filter(Boolean).join(', ') || (o.order_works ?? []).map((w) => w.name).filter(Boolean).join(', ')} — {money(itemsTotal(o.order_works ?? []))}
                  {o.due_date ? ` · выполнение ${dateRu(o.due_date)}` : ''}
                </div>
              </Link>
              <div className="flex flex-wrap gap-2">
                {o.status === 'in_progress' && <button className="btn-primary" disabled={loadingCompletion} onClick={() => startCompleting(o)}>{loadingCompletion ? 'Загрузка…' : 'Готов'}</button>}
                {o.status === 'ready' && <button className="btn-primary" onClick={() => change(o, 'issued')}>Выдан</button>}
                {(o.status === 'in_progress' || o.status === 'ready') && (
                  <button className="btn-danger" onClick={() => change(o, 'refused')}>Отказ</button>
                )}
                {(o.status === 'issued' || o.status === 'refused') && (
                  <button className="btn-ghost" onClick={() => change(o, 'in_progress')}>Вернуть в работу</button>
                )}
                {mode === 'archive' && <button className="btn-danger" onClick={async () => {
                  if (!window.confirm(`Удалить заказ ${orderLabel(o)} из архива без возможности восстановления?`)) return
                  try { await deleteArchivedOrder(o.id, o.sketch_path); await load() }
                  catch (e) { setError(e instanceof Error ? e.message : 'Не удалось удалить заказ') }
                }}>Удалить</button>}
              </div>
            </div>
          )
        })}
      </div>
      {completing && (
        <CompleteDialog order={completing} onClose={() => setCompleting(null)} onDone={() => { void load() }} />
      )}
    </div>
  )
}
