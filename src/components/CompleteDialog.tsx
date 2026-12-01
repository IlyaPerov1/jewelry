import { useState } from 'react'
import { markReady } from '../lib/orderActions'
import type { Order, OrderMaterial } from '../types/db'

type NumKey = 'issued_with_stone' | 'issued_without_stone' | 'metal_rest' | 'used_on_item' | 'losses'

const FIELDS: { key: NumKey; label: string; group: string }[] = [
  { key: 'issued_with_stone', label: 'Готовое изделие с камнем', group: 'Выдано заказчику' },
  { key: 'issued_without_stone', label: 'Готовое изделие без камня', group: 'Выдано заказчику' },
  { key: 'metal_rest', label: 'Остатки металла', group: 'Выдано заказчику' },
  { key: 'used_on_item', label: 'На изделие', group: 'Израсходовано материала' },
  { key: 'losses', label: 'Потери', group: 'Израсходовано материала' },
]

/** Окно, которое открывается при нажатии «Готов»: заполняются графы бланка «Выдано» и «Израсходовано» */
export default function CompleteDialog({
  order, onClose, onDone,
}: { order: Order; onClose: () => void; onDone: () => void }) {
  const [rows, setRows] = useState<OrderMaterial[]>(() => (order.order_materials ?? []).map((m) => ({ ...m })))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const set = (i: number, key: NumKey, v: string) =>
    setRows((r) => r.map((row, idx) => (idx === i ? { ...row, [key]: v === '' ? null : Number(v) } : row)))

  async function save() {
    setBusy(true)
    setError('')
    try {
      await markReady(order, rows)
      onDone()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось сохранить')
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-0 md:items-center md:p-4">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-auto rounded-t-xl bg-white p-5 md:rounded-xl">
        <h2 className="text-xl font-bold">Заказ {order.number} готов</h2>
        <p className="mb-4 text-sm text-ink-soft">
          Заполните графы бланка «Выдано заказчику» и «Израсходовано материала». Можно оставить пустыми.
        </p>

        <div className="space-y-4">
          {rows.length === 0 && <p className="text-sm text-ink-soft">В заказе нет строк с металлом и камнями.</p>}
          {rows.map((m, i) => (
            <div key={m.id ?? i} className="rounded-md border border-ink/15 p-3">
              <div className="mb-2 font-semibold">{m.name || `Строка ${i + 1}`}</div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                {FIELDS.map((f) => (
                  <div key={f.key}>
                    <label className="label text-xs">
                      <span className="block text-[10px] uppercase tracking-wide text-brass">{f.group}</span>
                      {f.label}, г
                    </label>
                    <input
                      className="input"
                      type="number" step="0.01" min="0" inputMode="decimal"
                      value={m[f.key] ?? ''}
                      onChange={(e) => set(i, f.key, e.target.value)}
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {error && <p className="mt-3 rounded-md bg-danger-soft p-3 text-sm text-danger">{error}</p>}
        <div className="mt-5 flex gap-2">
          <button className="btn-primary" disabled={busy} onClick={save}>{busy ? 'Сохраняю…' : 'Отметить готовым'}</button>
          <button className="btn-ghost" disabled={busy} onClick={onClose}>Отмена</button>
        </div>
      </div>
    </div>
  )
}
