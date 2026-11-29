import type { OrderItem } from '../../types/db'

export const emptyItem = (): OrderItem => ({ name: '', work_type: '', proba: '', weight: null, price: 0 })

interface Props {
  items: OrderItem[]
  onChange: (items: OrderItem[]) => void
}

export default function ItemsList({ items, onChange }: Props) {
  const set = (i: number, patch: Partial<OrderItem>) =>
    onChange(items.map((it, idx) => (idx === i ? { ...it, ...patch } : it)))

  return (
    <div className="space-y-3">
      {items.map((it, i) => (
        <div key={i} className="rounded-md border border-ink/15 bg-paper/60 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-medium text-ink-soft">Изделие {i + 1}</span>
            {items.length > 1 && (
              <button type="button" className="text-sm text-danger" onClick={() => onChange(items.filter((_, k) => k !== i))}>
                Удалить
              </button>
            )}
          </div>
          <div className="grid gap-3 md:grid-cols-6">
            <div className="md:col-span-3">
              <label className="label">Наименование</label>
              <input className="input" value={it.name} onChange={(e) => set(i, { name: e.target.value })} placeholder="Кольцо, цепочка…" />
            </div>
            <div className="md:col-span-3">
              <label className="label">Вид работы</label>
              <input className="input" value={it.work_type ?? ''} onChange={(e) => set(i, { work_type: e.target.value })} placeholder="Размер, пайка, замок…" />
            </div>
            <div>
              <label className="label">Проба</label>
              <input className="input" value={it.proba ?? ''} onChange={(e) => set(i, { proba: e.target.value })} placeholder="585" />
            </div>
            <div>
              <label className="label">Вес, г</label>
              <input
                className="input"
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                value={it.weight ?? ''}
                onChange={(e) => set(i, { weight: e.target.value === '' ? null : Number(e.target.value) })}
              />
            </div>
            <div className="md:col-span-2">
              <label className="label">Цена, ₽</label>
              <input
                className="input"
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                value={it.price || ''}
                onChange={(e) => set(i, { price: Number(e.target.value) })}
              />
            </div>
          </div>
        </div>
      ))}
      <button type="button" className="btn-ghost" onClick={() => onChange([...items, emptyItem()])}>
        + Добавить изделие
      </button>
    </div>
  )
}
