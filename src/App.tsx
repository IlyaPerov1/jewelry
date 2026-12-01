import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import ProtectedRoute from './components/ProtectedRoute'
import Layout from './components/Layout'
import LoginPage from './pages/LoginPage'
import HomePage from './pages/HomePage'
import NewOrderPage from './pages/NewOrderPage'
import InProgressPage from './pages/InProgressPage'
import ArchivePage from './pages/ArchivePage'
import OrderPage from './pages/OrderPage'
import EditOrderPage from './pages/EditOrderPage'
import PbBatchPage from './pages/PbBatchPage'
import ScanPage from './pages/ScanPage'
import SettingsPage from './pages/SettingsPage'

export default function App() {
  return (
    <HashRouter>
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
    </HashRouter>
  )
}
