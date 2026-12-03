import { lazy, Suspense } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import ProtectedRoute from './components/ProtectedRoute'
import Layout from './components/Layout'

// Load a screen only when it is opened. In particular, the mobile camera scanner
// and large order form code are not sent during the initial page load.
const LoginPage = lazy(() => import('./pages/LoginPage'))
const HomePage = lazy(() => import('./pages/HomePage'))
const NewOrderPage = lazy(() => import('./pages/NewOrderPage'))
const InProgressPage = lazy(() => import('./pages/InProgressPage'))
const ArchivePage = lazy(() => import('./pages/ArchivePage'))
const OrderPage = lazy(() => import('./pages/OrderPage'))
const EditOrderPage = lazy(() => import('./pages/EditOrderPage'))
const PbBatchPage = lazy(() => import('./pages/PbBatchPage'))
const ScanPage = lazy(() => import('./pages/ScanPage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))

export default function App() {
  return (
    <HashRouter>
      <Suspense fallback={<div className="p-6 text-center text-sm text-ink-soft">Открываю экран…</div>}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<Layout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/new/:type" element={<NewOrderPage />} />
            <Route path="/active" element={<InProgressPage />} />
            <Route path="/archive" element={<ArchivePage />} />
            <Route path="/order/:id" element={<OrderPage />} />
            <Route path="/order/:id/edit" element={<EditOrderPage />} />
            <Route path="/pb" element={<PbBatchPage />} />
            <Route path="/scan" element={<ScanPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </HashRouter>
  )
}
