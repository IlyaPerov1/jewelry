import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getPassport, getSketchUrl, listPbBatch, markPbPrinted } from '../api/orders'
import { listEmployees } from '../api/employees'
import { useIsMobile } from '../hooks/useIsMobile'
import { dateRu, itemsTotal, money, orderLabel } from '../lib/format'
import type { Employee, Order, Passport } from '../types/db'
import PrintOrderBO10 from '../components/print/PrintOrderBO10'

interface PrintItem { order: Order; passport: Passport | null; sketchUrl: string | null }

export default function PbBatchPage() {
  const mobile = useIsMobile()
  const [orders, setOrders] = useState<Order[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [showPrinted, setShowPrinted] = useState(false)
  const [printData, setPrintData] = useState<PrintItem[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const [o, e] = await Promise.all([listPbBatch(showPrinted), listEmployees(true)])
      setOrders(o)
      setEmployees(e)
      setSelected(new Set())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки')
    }
  }, [showPrinted])

  useEffect(() => { load() }, [load])

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s)
      n.has(id) ? n.delete(id) : n.add(id)
      return n
    })

  async function printSelected() {
    const chosen = orders.filter((o) => selected.has(o.id))
    if (chosen.length === 0) return
    setBusy(true)
    setError('')
    try {
      const data: PrintItem[] = await Promise.all(
        chosen.map(async (order) => ({
          order,
          passport: await getPassport(order.id).catch(() => null),
          sketchUrl: order.sketch_path ? await getSketchUrl(order.sketch_path) : null,
        })),
      )
      setPrintData(data)
      // даём React отрисовать формы и QR-коды, затем открываем печать
      await new Promise((r) => setTimeout(r, 800))
      window.print()
      if (window.confirm('Отметить эти заказы как напечатанные для пробирной палаты?')) {
        await markPbPrinted(chosen.map((o) => o.id))
        await load()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка печати')
    } finally {
      setPrintData([])
      setBusy(false)
    }
  }

  if (mobile) {
    return (
      <div className="card">
        <p>Партия пробирной палаты доступна только на компьютере.</p>
        <Link to="/" className="btn-ghost mt-3">На главную</Link>
      </div>
    )
  }

  const empName = (id: string | null) => employees.find((e) => e.id === id)?.name ?? '—'

  return (
    <>
      <div className="print:hidden space-y-4">
        <h1 className="text-2xl font-bold">Партия пробирной палаты</h1>
        <p className="text-ink-soft">Заказы на изготовление с отметкой «Требуется пробирная палата». Выберите нужные и напечатайте по одной копии «Экземпляр пробирной палаты».</p>

        <div className="flex flex-wrap items-center gap-4">
          <button className="btn-primary" disabled={busy || selected.size === 0} onClick={printSelected}>
            {busy ? 'Готовлю печать…' : `Печать выбранных (${selected.size})`}
          </button>
          <button className="btn-ghost" onClick={() => setSelected(new Set(orders.map((o) => o.id)))}>Выбрать все</button>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={showPrinted} onChange={(e) => setShowPrinted(e.target.checked)} />
            Показывать уже напечатанные
          </label>
        </div>

        {error && <p className="rounded-md bg-danger-soft p-3 text-sm text-danger">{error}</p>}
        {orders.length === 0 && <p className="text-ink-soft">Нет заказов для печати.</p>}

        <div className="space-y-2">
          {orders.map((o) => (
            <label key={o.id} className="card flex cursor-pointer items-center gap-4">
              <input type="checkbox" className="h-5 w-5 accent-[#0E4D4A]" checked={selected.has(o.id)} onChange={() => toggle(o.id)} />
              <div className="flex-1">
                <div className="font-semibold">{orderLabel(o)} · {o.customer_name}</div>
                <div className="text-sm text-ink-soft">
                  {(o.order_materials ?? []).map((i) => i.name).filter(Boolean).join(', ')} — {money(itemsTotal(o.order_works ?? []))} · {dateRu(o.created_at)}
                </div>
              </div>
              {o.pb_printed_at && <span className="text-xs text-ink-soft">напечатано {dateRu(o.pb_printed_at)}</span>}
            </label>
          ))}
        </div>
      </div>

      <div className="hidden print:block">
        {printData.map((p) => (
          <PrintOrderBO10
            key={p.order.id}
            order={p.order}
            passport={p.passport}
            employeeName={empName(p.order.employee_id)}
            label="Экземпляр пробирной палаты"
            sketchUrl={p.sketchUrl}
          />
        ))}
      </div>
    </>
  )
}
