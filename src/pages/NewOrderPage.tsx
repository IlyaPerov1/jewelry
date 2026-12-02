import { Navigate, useParams } from 'react-router-dom'
import OrderForm from '../components/OrderForm/OrderForm'

export default function NewOrderPage() {
  const { type } = useParams()
  if (type !== 'repair' && type !== 'custom' && type !== 'unnumbered') return <Navigate to="/" replace />
  return <OrderForm type={type} />
}
