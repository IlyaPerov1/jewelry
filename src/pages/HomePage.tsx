import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getStats, ORDERS_CHANGED_EVENT } from '../api/orders'
import { useIsMobile } from '../hooks/useIsMobile'

export default function HomePage() {
  const mobile = useIsMobile()
  const [stats, setStats] = useState<{ inProgress: number; ready: number; overdue: number } | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const load = () => getStats().then(setStats).catch((e) => setError(e.message))
    load()
    window.addEventListener(ORDERS_CHANGED_EVENT, load)
    return () => window.removeEventListener(ORDERS_CHANGED_EVENT, load)
  }, [])

  const Stat = ({ label, value, tone, to }: { label: string; value?: number; tone: string; to: string }) => (
    <Link to={to} aria-label={`${label}: ${value ?? 'загрузка'}. Открыть список заказов`} className={`block rounded-lg border p-4 transition hover:-translate-y-0.5 hover:shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${tone}`}>
      <div className="text-3xl font-bold">{value ?? '…'}</div>
      <div className="text-sm">{label}</div>
    </Link>
  )

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 md:gap-4">
          <Link to="/new/repair" className="rounded-lg bg-brand p-10 text-3xl font-bold text-white hover:bg-brand-dark">
            Ремонт
            <div className="mt-1 text-base font-normal text-white/75">Квитанция БО-3</div>
          </Link>
          <Link to="/new/custom" className="rounded-lg border-2 border-brass bg-white p-10 text-3xl font-bold text-ink hover:bg-brass-soft">
            Заказ изделия
            <div className="mt-1 text-base font-normal text-ink-soft">Заказ БО-10 ДМ</div>
          </Link>
          <Link to="/new/unnumbered" className="rounded-lg border-2 border-ink/15 bg-white p-6 text-2xl font-bold text-ink hover:bg-paper sm:col-span-2">
            Заказ Б/Н <span className="text-base font-normal text-ink-soft">Без номера · без счётчика</span>
          </Link>
          {mobile && <Link to="/scan" className="rounded-lg bg-brand-dark p-5 text-center text-xl font-semibold text-white sm:col-span-2">Сканировать QR</Link>}
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Stat label="В работе" value={stats?.inProgress} to="/active?status=in_progress" tone="border-brass/40 bg-brass-soft text-[#7A5A22]" />
        <Stat label="Готово" value={stats?.ready} to="/active?status=ready" tone="border-brand/30 bg-brand-soft text-brand-dark" />
        <Stat label="Просрочено" value={stats?.overdue} to="/active?status=in_progress&overdue=1" tone="border-danger/30 bg-danger-soft text-danger" />
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}

      <div className="flex gap-3">
        <Link to="/active" className="btn-ghost">Заказы в работе</Link>
        <Link to="/archive" className="btn-ghost">Архив</Link>
      </div>
    </div>
  )
}
