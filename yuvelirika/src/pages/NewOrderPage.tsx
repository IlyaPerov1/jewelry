import { Link, Navigate, useParams } from 'react-router-dom'
import OrderForm from '../components/OrderForm/OrderForm'
import { useIsMobile } from '../hooks/useIsMobile'

export default function NewOrderPage() {
  const { type } = useParams()
  const mobile = useIsMobile()
  if (type !== 'repair' && type !== 'custom') return <Navigate to="/" replace />
  if (mobile)
    return (
      <div className="card">
        <p>Создание заказов доступно только на компьютере.</p>
        <Link to="/" className="btn-ghost mt-3">На главную</Link>
      </div>
    )
  return <OrderForm type={type} />
}
