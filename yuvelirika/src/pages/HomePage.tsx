import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getStats } from '../api/orders'
import { useIsMobile } from '../hooks/useIsMobile'

export default function HomePage() {
  const mobile = useIsMobile()
  const [stats, setStats] = useState<{ inProgress: number; ready: number; overdue: number } | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    getStats().then(setStats).catch((e) => setError(e.message))
  }, [])

  const Stat = ({ label, value, tone }: { label: string; value?: number; tone: string }) => (
    <div className={`rounded-lg border p-4 ${tone}`}>
      <div className="text-3xl font-bold">{value ?? '…'}</div>
      <div className="text-sm">{label}</div>
    </div>
  )

  return (
    <div className="space-y-6">
      {mobile ? (
        <Link to="/scan" className="block rounded-lg bg-brand p-8 text-center text-2xl font-semibold text-white">
          Сканировать QR
        </Link>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <Link to="/new/repair" className="rounded-lg bg-brand p-10 text-3xl font-bold text-white hover:bg-brand-dark">
            Ремонт
            <div className="mt-1 text-base font-normal text-white/75">Квитанция БО-3</div>
          </Link>
          <Link to="/new/custom" className="rounded-lg border-2 border-brass bg-white p-10 text-3xl font-bold text-ink hover:bg-brass-soft">
            Заказ изделия
            <div className="mt-1 text-base font-normal text-ink-soft">Заказ БО-10 ДМ</div>
          </Link>
        </div>
      )}

      <div className="grid grid-cols-3 gap-3">
        <Stat label="В работе" value={stats?.inProgress} tone="border-brass/40 bg-brass-soft text-[#7A5A22]" />
        <Stat label="Готово" value={stats?.ready} tone="border-brand/30 bg-brand-soft text-brand-dark" />
        <Stat label="Просрочено" value={stats?.overdue} tone="border-danger/30 bg-danger-soft text-danger" />
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}

      <div className="flex gap-3">
        <Link to="/active" className="btn-ghost">Заказы в работе</Link>
        <Link to="/archive" className="btn-ghost">Архив</Link>
      </div>
    </div>
  )
}
