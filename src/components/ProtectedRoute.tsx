import { useEffect, useState } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { reloadIfNewVersionIsAvailable } from '../lib/appVersion'

export default function ProtectedRoute() {
  const { session, loading } = useAuth()
  const userId = session?.user.id ?? null
  const [checkedUserId, setCheckedUserId] = useState<string | null>(null)

  useEffect(() => {
    if (loading) return
    if (!userId) {
      setCheckedUserId(null)
      return
    }

    let active = true
    void reloadIfNewVersionIsAvailable().finally(() => {
      if (active) setCheckedUserId(userId)
    })
    return () => { active = false }
  }, [loading, userId])

  if (loading || (userId && checkedUserId !== userId)) return <div className="p-8 text-ink-soft">Проверяю обновление…</div>
  if (!session) return <Navigate to="/login" replace />
  return <Outlet />
}
