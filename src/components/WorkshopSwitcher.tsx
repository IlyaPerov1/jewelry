import { useEffect, useState } from 'react'
import { createWorkshop, listWorkshops, selectWorkshop, type Workshop, WORKSHOP_CHANGED_EVENT } from '../api/workshops'

export default function WorkshopSwitcher() {
  const [shops, setShops] = useState<Workshop[]>([])
  const [active, setActive] = useState('')
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  useEffect(() => {
    const refresh = () => listWorkshops().then((items) => {
      setShops(items)
      const current = localStorage.getItem('yuvelirika.activeWorkshop')
      const chosen = items.find((w) => w.id === current) ?? items[0]
      if (chosen) {
        localStorage.setItem('yuvelirika.activeWorkshop', chosen.id)
        localStorage.setItem('yuvelirika.activeWorkshop.details', JSON.stringify(chosen))
        setActive(chosen.id)
        if (current !== chosen.id) window.dispatchEvent(new Event(WORKSHOP_CHANGED_EVENT))
      }
    }).catch((e) => setError(e.message))
    const updated = () => { refresh() }
    const selectionChanged = () => setActive(localStorage.getItem('yuvelirika.activeWorkshop') || '')
    refresh()
    window.addEventListener('workshop-updated', updated)
    window.addEventListener(WORKSHOP_CHANGED_EVENT, selectionChanged)
    return () => {
      window.removeEventListener('workshop-updated', updated)
      window.removeEventListener(WORKSHOP_CHANGED_EVENT, selectionChanged)
    }
  }, [])
  async function add() {
    const cleanName = name.trim()
    if (!cleanName) { setError('Введите название мастерской'); return }
    try {
      const w = await createWorkshop(cleanName, address.trim())
      selectWorkshop(w)
    } catch (e) { setError(e instanceof Error ? e.message : 'Не удалось создать мастерскую') }
  }
  return <>
  <div className="flex items-center gap-2">
    {error && <span className="text-xs text-danger">{error}</span>}
    <select aria-label="Мастерская" className="max-w-[55vw] rounded-md border border-ink/20 bg-white px-2 py-1.5 text-sm" value={active} onChange={(e) => { const w = shops.find((x) => x.id === e.target.value); if (w) selectWorkshop(w) }}>
      {shops.map((w) => <option key={w.id} value={w.id}>{w.address.trim() || w.name}</option>)}
    </select>
    <button type="button" className="rounded-full border border-ink/20 px-2.5 py-1 text-lg leading-none" title="Добавить мастерскую" onClick={() => { setCreating(true); setError('') }}>+</button>
  </div>
  {creating && <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4" role="presentation">
    <form className="w-full max-w-md space-y-3 rounded-xl bg-white p-5 shadow-xl" onSubmit={(e) => { e.preventDefault(); add() }}>
      <h2 className="text-lg font-semibold">Новая мастерская</h2>
      <label className="block"><span className="label">Название</span><input autoFocus className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Например, Мастерская 3" /></label>
      <label className="block"><span className="label">Адрес</span><input className="input" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Адрес для верхнего переключателя и бланков" /></label>
      {error && <p className="text-sm text-danger">{error}</p>}
      <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setCreating(false)}>Отмена</button><button className="btn-primary">Создать</button></div>
    </form>
  </div>}
  </>
}
