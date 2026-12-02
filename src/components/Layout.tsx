import { useEffect, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { logout } from '../api/auth'
import { useIsMobile } from '../hooks/useIsMobile'
import { WORKSHOP_CHANGED_EVENT } from '../api/workshops'
import WorkshopSwitcher from './WorkshopSwitcher'

export default function Layout() {
  const mobile = useIsMobile()
  const nav = useNavigate()
  const [workshopRevision, setWorkshopRevision] = useState(0)

  useEffect(() => {
    const refreshWorkshopData = () => setWorkshopRevision((revision) => revision + 1)
    window.addEventListener(WORKSHOP_CHANGED_EVENT, refreshWorkshopData)
    return () => window.removeEventListener(WORKSHOP_CHANGED_EVENT, refreshWorkshopData)
  }, [])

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
