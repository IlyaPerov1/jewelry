import { useEffect, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { logout } from '../api/auth'
import { useIsMobile } from '../hooks/useIsMobile'
import { WORKSHOP_CHANGED_EVENT } from '../api/workshops'
import { currentWorkshopId, supabase } from '../api/supabase'
import { invalidateOrderCaches, ORDERS_CHANGED_EVENT } from '../api/orders'
import WorkshopSwitcher from './WorkshopSwitcher'

export default function Layout() {
  const mobile = useIsMobile()
  const nav = useNavigate()
  const [workshopRevision, setWorkshopRevision] = useState(0)
  const [realtimeStatus, setRealtimeStatus] = useState<'connecting' | 'connected' | 'disconnected'>('connecting')

  useEffect(() => {
    const refreshWorkshopData = () => setWorkshopRevision((revision) => revision + 1)
    window.addEventListener(WORKSHOP_CHANGED_EVENT, refreshWorkshopData)
    return () => window.removeEventListener(WORKSHOP_CHANGED_EVENT, refreshWorkshopData)
  }, [])

  useEffect(() => {
    const workshopId = currentWorkshopId()
    if (!workshopId) {
      setRealtimeStatus('disconnected')
      return
    }
    let hasSubscribed = false
    let disposed = false
    let changeTimer: number | undefined
    const pendingOrderIds = new Set<string>()
    let refreshAllOrders = false
    const refresh = (id: string | null) => {
      if (id) pendingOrderIds.add(id)
      else refreshAllOrders = true
      if (changeTimer) window.clearTimeout(changeTimer)
      changeTimer = window.setTimeout(() => {
        if (disposed) return
        const changedId = !refreshAllOrders && pendingOrderIds.size === 1
          ? pendingOrderIds.values().next().value as string
          : null
        pendingOrderIds.clear()
        refreshAllOrders = false
        invalidateOrderCaches()
        window.dispatchEvent(new CustomEvent(ORDERS_CHANGED_EVENT, { detail: { id: changedId } }))
      }, 120)
    }
    const channel = supabase
      .channel(`orders:${workshopId}`)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'orders', filter: `workshop_id=eq.${workshopId}`,
      }, (payload) => {
        const row = payload.eventType === 'DELETE' ? payload.old : payload.new
        const id = (row as { id?: string } | null)?.id
        refresh(id ?? null)
      })
      // Postgres Changes does not apply filters to DELETE events. They only trigger a
      // refresh; the client never displays the deleted row from this unfiltered event.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'orders' }, () => refresh(null))
      .subscribe((status) => {
        if (disposed) return
        if (status === 'SUBSCRIBED') {
          setRealtimeStatus('connected')
          // Also refresh after (re)connecting: Realtime events are not a durable change log.
          refresh(null)
          hasSubscribed = true
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setRealtimeStatus('disconnected')
          if (hasSubscribed) invalidateOrderCaches()
        } else {
          setRealtimeStatus('connecting')
        }
      })

    const refreshOnReturn = () => {
      refresh(null)
    }
    window.addEventListener('focus', refreshOnReturn)
    return () => {
      disposed = true
      if (changeTimer) window.clearTimeout(changeTimer)
      window.removeEventListener('focus', refreshOnReturn)
      void supabase.removeChannel(channel)
    }
  }, [workshopRevision])

  useEffect(() => {
    if (realtimeStatus === 'connected') return
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return
      invalidateOrderCaches()
      window.dispatchEvent(new CustomEvent(ORDERS_CHANGED_EVENT, { detail: { id: null } }))
    }, 60_000)
    return () => window.clearInterval(timer)
  }, [realtimeStatus])

  const links = [
    { to: '/', label: 'Главная', end: true },
    { to: '/active', label: 'В работе' },
    { to: '/archive', label: 'Архив' },
    ...(mobile ? [{ to: '/scan', label: 'Сканер' }] : [{ to: '/pb', label: 'Партия пробирной палаты' }]),
    { to: '/settings', label: 'Настройки' },
  ]
  const cls = ({ isActive }: { isActive: boolean }) =>
    isActive ? 'text-brand font-semibold' : 'text-ink-soft hover:text-ink'

  return (
    <div className="min-h-screen pb-20 md:pb-0">
      <header className="print:hidden sticky top-0 z-20 border-b border-ink/10 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-4">
            <button onClick={() => nav('/')} className="text-left text-xl font-bold tracking-tight text-brand">Ювелирика</button>
            <WorkshopSwitcher />
          </div>
          {!mobile && (
            <nav className="flex gap-6 text-sm">
              {links.map((l) => (
                <NavLink key={l.to} to={l.to} end={l.end} className={cls}>
                  {l.label}
                </NavLink>
              ))}
            </nav>
          )}
          <button
            className="text-sm text-ink-soft hover:text-ink"
            onClick={async () => {
              await logout()
              nav('/login')
            }}
          >
            Выйти
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-5 print:max-w-none print:p-0">
        {realtimeStatus !== 'connected' && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md bg-brass-soft p-3 text-sm text-ink">
            <span>{realtimeStatus === 'connecting' ? 'Подключаю живое обновление…' : 'Живое обновление временно недоступно. После возвращения в приложение данные будут сверены.'}</span>
            <button type="button" className="font-semibold underline" onClick={() => {
              invalidateOrderCaches()
              window.dispatchEvent(new CustomEvent(ORDERS_CHANGED_EVENT, { detail: { id: null } }))
            }}>Обновить данные</button>
          </div>
        )}
        <div key={workshopRevision}>
          <Outlet />
        </div>
      </main>

      {mobile && (
        <nav className="print:hidden fixed inset-x-0 bottom-0 z-20 flex justify-around border-t border-ink/10 bg-white py-3 text-sm">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={cls}>
              {l.label}
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  )
}
