import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { createOrder, uploadSketch } from '../../api/orders'
import { listEmployees } from '../../api/employees'
import { itemsTotal, money } from '../../lib/format'
import { TYPE_LABEL, type Employee, type OrderItem, type OrderType } from '../../types/db'
import ItemsList, { emptyItem } from './ItemsList'
import SketchBlock from './SketchBlock'

export default function OrderForm({ type }: { type: OrderType }) {
  const nav = useNavigate()
  const [employees, setEmployees] = useState<Employee[]>([])
  const [customer, setCustomer] = useState('')
  const [phone, setPhone] = useState('')
  const [pSeries, setPSeries] = useState('')
  const [pNumber, setPNumber] = useState('')
  const [employeeId, setEmployeeId] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [requiresPb, setRequiresPb] = useState(false)
  const [items, setItems] = useState<OrderItem[]>([emptyItem()])
  const [prepayment, setPrepayment] = useState(0)
  const [sketchMode, setSketchMode] = useState<'photo' | 'blank'>('blank')
  const [sketchFile, setSketchFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    listEmployees().then(setEmployees).catch((e) => setError(e.message))
  }, [])

  const total = itemsTotal(items)
  const rest = Math.max(0, total - (prepayment || 0))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!customer.trim()) return setError('Укажите ФИО заказчика')
    if (!phone.trim()) return setError('Укажите телефон')
    if (!employeeId) return setError('Выберите ответственного сотрудника')
    const clean = items.filter((i) => i.name.trim())
    if (clean.length === 0) return setError('Добавьте хотя бы одно изделие с наименованием')
    if (prepayment > total) return setError('Предоплата больше итоговой суммы')

    setBusy(true)
    try {
      let sketchPath: string | null = null
      if (sketchMode === 'photo' && sketchFile) sketchPath = await uploadSketch(sketchFile)
      const res = await createOrder(
        {
          type,
          customer_name: customer.trim(),
          phone: phone.trim(),
          passport_series: pSeries.trim(),
          passport_number: pNumber.trim(),
          employee_id: employeeId,
          requires_pb: type === 'custom' ? requiresPb : false,
          sketch_type: sketchMode === 'photo' && sketchPath ? 'photo' : 'blank',
          sketch_path: sketchPath,
          prepayment: prepayment || 0,
          due_date: dueDate,
        },
        clean,
      )
      nav(`/order/${res.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить заказ')
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <h1 className="text-2xl font-bold">{type === 'repair' ? 'Новый ремонт' : 'Новый заказ на изготовление'}</h1>
      <p className="-mt-3 text-sm text-ink-soft">Тип: {TYPE_LABEL[type]}</p>

      <section className="card">
        <h2 className="h-section">Заказчик</h2>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="label">ФИО</label>
            <input className="input" value={customer} onChange={(e) => setCustomer(e.target.value)} />
          </div>
          <div>
            <label className="label">Телефон</label>
            <input className="input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="8 900 000-00-00" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Паспорт: серия</label>
              <input className="input" inputMode="numeric" maxLength={5} value={pSeries} onChange={(e) => setPSeries(e.target.value)} />
            </div>
            <div>
              <label className="label">Номер</label>
              <input className="input" inputMode="numeric" maxLength={7} value={pNumber} onChange={(e) => setPNumber(e.target.value)} />
            </div>
          </div>
        </div>
      </section>

      <section className="card">
        <h2 className="h-section">Изделия</h2>
        <ItemsList items={items} onChange={setItems} />
      </section>

      <section className="card">
        <h2 className="h-section">Оплата и сроки</h2>
        <div className="grid gap-3 md:grid-cols-3">
          <div>
            <label className="label">Предоплата, ₽</label>
            <input className="input" type="number" min="0" step="0.01" inputMode="decimal" value={prepayment || ''} onChange={(e) => setPrepayment(Number(e.target.value))} />
          </div>
          <div>
            <label className="label">Срок готовности</label>
            <input className="input" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          <div className="rounded-md bg-brand-soft p-3 text-sm">
            <div className="flex justify-between"><span>Итого</span><b>{money(total)}</b></div>
            <div className="flex justify-between"><span>К доплате</span><b>{money(rest)}</b></div>
          </div>
        </div>
        {type === 'custom' && (
          <label className="mt-4 flex items-center gap-2 text-base">
            <input type="checkbox" className="h-5 w-5 accent-[#0E4D4A]" checked={requiresPb} onChange={(e) => setRequiresPb(e.target.checked)} />
            Требуется пробирная палата
          </label>
        )}
      </section>

      <section className="card">
        <h2 className="h-section">Эскиз</h2>
        <SketchBlock mode={sketchMode} file={sketchFile} onMode={setSketchMode} onFile={setSketchFile} />
      </section>

      <section className="card">
        <h2 className="h-section">Ответственный</h2>
        <select className="input md:max-w-sm" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
          <option value="">Выберите сотрудника</option>
          {employees.map((e) => (
            <option key={e.id} value={e.id}>{e.name}</option>
          ))}
        </select>
        {employees.length === 0 && (
          <p className="mt-2 text-sm text-danger">Сначала добавьте сотрудников в разделе «Настройки».</p>
        )}
      </section>

      {error && <p className="rounded-md bg-danger-soft p-3 text-sm text-danger">{error}</p>}
      <button className="btn-primary w-full md:w-auto md:px-10" disabled={busy}>
        {busy ? 'Сохраняю…' : 'Создать заказ'}
      </button>
    </form>
  )
}
