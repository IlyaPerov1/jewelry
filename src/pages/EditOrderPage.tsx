import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { getOrder, getPassport, getSketchUrl } from '../api/orders'
import OrderForm, { type EditInit } from '../components/OrderForm/OrderForm'

export default function EditOrderPage() {
  const { id } = useParams()
  const [init, setInit] = useState<EditInit | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!id) return
    ;(async () => {
      try {
        const [order, passport] = await Promise.all([
          getOrder(id),
          getPassport(id).catch(() => null),
        ])
        const sketchUrl = order.sketch_path ? await getSketchUrl(order.sketch_path) : null
        setInit({ order, passport, sketchUrl })
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Не удалось загрузить заказ')
      }
    })()
  }, [id])

  if (error) return <p className="rounded-md bg-danger-soft p-3 text-danger">{error}</p>
  if (!init) return <p className="text-ink-soft">Загрузка…</p>
  return <OrderForm key={id} type={init.order.type} edit={init} />
}
