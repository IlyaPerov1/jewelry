import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getOrder, getPassport, getSketchUrl } from '../api/orders'
import { useIsMobile } from '../hooks/useIsMobile'
import OrderForm, { type EditInit } from '../components/OrderForm/OrderForm'

export default function EditOrderPage() {
  const { id } = useParams()
  const mobile = useIsMobile()
  const [init, setInit] = useState<EditInit | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!id) return
    ;(async () => {
      try {
        const order = await getOrder(id)
        const passport = await getPassport(id).catch(() => null)
        const sketchUrl = order.sketch_path ? await getSketchUrl(order.sketch_path) : null
        setInit({ order, passport, sketchUrl })
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Не удалось загрузить заказ')
      }
    })()
  }, [id])

  if (mobile)
    return (
      <div className="card">
        <p>Редактирование заказов доступно только на компьютере.</p>
        <Link to={`/order/${id}`} className="btn-ghost mt-3">Назад к заказу</Link>
      </div>
    )
  if (error) return <p className="rounded-md bg-danger-soft p-3 text-danger">{error}</p>
  if (!init) return <p className="text-ink-soft">Загрузка…</p>
  return <OrderForm key={id} type={init.order.type} edit={init} />
}
