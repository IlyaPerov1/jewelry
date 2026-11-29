import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import QrScanner from '../components/QrScanner'
import { findOrderByNumber } from '../api/orders'

export default function ScanPage() {
  const nav = useNavigate()
  const busy = useRef(false)
  const [message, setMessage] = useState('')
  const [manual, setManual] = useState('')

  async function open(text: string) {
    if (busy.current) return
    busy.current = true
    setMessage('')
    try {
      const found = await findOrderByNumber(text.trim())
      if (found) return nav(`/order/${found.id}`)
      setMessage(`Заказ «${text.trim()}» не найден`)
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Ошибка поиска')
    }
    setTimeout(() => { busy.current = false }, 1500)
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Сканер QR</h1>
      <p className="text-sm text-ink-soft">Наведите камеру на QR-код в квитанции.</p>
      <QrScanner onResult={open} />
      {message && <p className="rounded-md bg-danger-soft p-3 text-sm text-danger">{message}</p>}
      <form
        className="flex gap-2"
        onSubmit={(e) => { e.preventDefault(); if (manual.trim()) { busy.current = false; open(manual) } }}
      >
        <input className="input" placeholder="Или введите номер: 2026-0001" value={manual} onChange={(e) => setManual(e.target.value)} />
        <button className="btn-primary">Найти</button>
      </form>
    </div>
  )
}
