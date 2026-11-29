import { STATUS_LABEL, type OrderStatus } from '../types/db'

const STYLE: Record<OrderStatus, string> = {
  in_progress: 'bg-brass-soft text-[#7A5A22]',
  ready: 'bg-brand-soft text-brand-dark',
  issued: 'bg-ink/10 text-ink-soft',
  refused: 'bg-danger-soft text-danger',
}

export default function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span className={`inline-block rounded px-2 py-0.5 text-xs font-semibold ${STYLE[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  )
}
