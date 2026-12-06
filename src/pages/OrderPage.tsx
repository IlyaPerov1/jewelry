import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  addComment, deleteComment, getOrder, getPassport, getSketchUrl, listComments, listHistory, ORDERS_CHANGED_EVENT,
} from '../api/orders'
import { listEmployees } from '../api/employees'
import { applyStatus } from '../lib/orderActions'
import { useIsMobile } from '../hooks/useIsMobile'
import { dateRu, dateTimeRu, itemsTotal, money, qrValue } from '../lib/format'
import { saveErrorMessage } from '../lib/errors'
import {
  STATUS_LABEL, TYPE_LABEL,
  type Employee, type HistoryRow, type Order, type OrderComment, type OrderStatus, type Passport,
} from '../types/db'
import StatusBadge from '../components/StatusBadge'
import Qr from '../components/Qr'
import CompleteDialog from '../components/CompleteDialog'
import PrintReceiptBO3 from '../components/print/PrintReceiptBO3'
import PrintOrderBO10 from '../components/print/PrintOrderBO10'

function Fact({ label, value }: { label: string; value: number | string | null | undefined }) {
  if (value == null || value === '') return null
  return <span className="mr-3 whitespace-nowrap"><span className="text-ink-soft">{label}:</span> {value}</span>
}

export default function OrderPage() {
  const { id } = useParams()
  const mobile = useIsMobile()
  const [order, setOrder] = useState<Order | null>(null)
  const [employees, setEmployees] = useState<Employee[]>([])
  const [history, setHistory] = useState<HistoryRow[]>([])
  const [comments, setComments] = useState<OrderComment[]>([])
  const [newComment, setNewComment] = useState('')
  const [commentPhotos, setCommentPhotos] = useState<File[]>([])
  const [commentBusy, setCommentBusy] = useState(false)
  const [passport, setPassport] = useState<Passport | null>(null)
  const [sketchUrl, setSketchUrl] = useState<string | null>(null)
  const [completing, setCompleting] = useState(false)
  const [printOpen, setPrintOpen] = useState(false)
  const [selectedCopies, setSelectedCopies] = useState<string[]>([])
  const [printCopies, setPrintCopies] = useState<string[]>([])
  const [printPending, setPrintPending] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!id) return
    setError('')
    try {
      // Start the employee lookup while the main order request is in flight.
      // The order card can render as soon as its primary record arrives.
      const employeesPromise = listEmployees(true).then(
        (value) => ({ value }),
        (error) => ({ error }),
      )
      const o = await getOrder(id)
      setOrder(o)
      const [employees, hist, comms, passportData, sketch] = await Promise.all([
        employeesPromise,
        listHistory(id).then((value) => ({ value }), (error) => ({ error })),
        listComments(id).then((value) => ({ value }), (error) => ({ error })),
        getPassport(id).then((value) => ({ value }), (error) => ({ error })),
        o.sketch_path
          ? getSketchUrl(o.sketch_path).then((value) => ({ value }), (error) => ({ error }))
          : Promise.resolve({ value: null }),
      ])
      if ('value' in employees) setEmployees(employees.value)
      if ('value' in hist) setHistory(hist.value)
      if ('value' in comms) setComments(comms.value)
      if ('value' in passportData) setPassport(passportData.value)
      if ('value' in sketch) setSketchUrl(sketch.value)
      if ([employees, hist, comms, passportData, sketch].some((result) => 'error' in result)) {
        setError('Часть данных заказа не загрузилась. Проверьте соединение и откройте заказ ещё раз.')
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось загрузить заказ')
    }
  }, [id, mobile])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    const changed = (event: Event) => {
      const changedId = (event as CustomEvent<{ id?: string | null }>).detail?.id
      if (!changedId || changedId === id) void load()
    }
    window.addEventListener(ORDERS_CHANGED_EVENT, changed)
    return () => window.removeEventListener(ORDERS_CHANGED_EVENT, changed)
  }, [id, load])

  useEffect(() => {
    if (!printPending) return
    const frame = window.requestAnimationFrame(() => {
      window.print()
      setPrintPending(false)
    })
    return () => window.cancelAnimationFrame(frame)
  }, [printPending, printCopies])

  async function change(s: Exclude<OrderStatus, 'ready'>) {
    if (!order) return
    if (s === 'refused' && !window.confirm('Отметить заказ как «Отказ»?')) return
    try {
      await applyStatus(order, s)
      load()
    } catch (e) {
      setError(saveErrorMessage(e, 'Не удалось сменить статус'))
    }
  }

  async function postComment() {
    const t = newComment.trim()
    if ((!t && !commentPhotos.length) || !id || commentBusy) return
    setCommentBusy(true)
    try {
      await addComment(id, t, commentPhotos)
      setNewComment('')
      setCommentPhotos([])
      setComments(await listComments(id))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось сохранить комментарий')
    } finally {
      setCommentBusy(false)
    }
  }

  if (!order) return error
    ? <p className="rounded-md bg-danger-soft p-3 text-danger">{error}</p>
    : <p className="text-ink-soft">Загрузка…</p>

  const empName = (eid: string | null) => employees.find((e) => e.id === eid)?.name ?? '—'
  const materials = order.order_materials ?? []
  const works = order.order_works ?? []
  const total = itemsTotal(works)
  const copyOptions = order.type === 'repair'
    ? ['1 экз. Квитанция', '2 экз. Копия квитанции']
    : order.requires_pb
    ? ['Экземпляр заказчика', 'Экземпляр мастерской', 'Экземпляр пробирной палаты']
    : ['Экземпляр заказчика', 'Экземпляр мастерской']

  return (
    <>
      <div className="print:hidden space-y-4">
        {error && <p className="rounded-md bg-danger-soft p-3 text-sm text-danger">{error}</p>}
        <Link to="/active" className="text-sm text-ink-soft hover:text-ink">← К списку</Link>

        <div className="card flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold">{order.number ? `№ ${order.number}` : <b>Б/Н</b>}</h1>
              <StatusBadge status={order.status} />
              {order.requires_pb && <span className="text-sm font-semibold text-brass">Требуется пробирная палата</span>}
            </div>
            <div className="mt-1 text-ink-soft">{TYPE_LABEL[order.type]} · принят {dateRu(order.created_at)} · исполнение {dateRu(order.due_date)} · опробирован {dateRu(order.sealed_at)}</div>
            <div className="mt-3 text-lg font-semibold">{order.customer_name}</div>
            <div>{order.phone}</div>
            {order.address && <div className="text-sm text-ink-soft">{order.address}</div>}
            {passport && (passport.series || passport.number || passport.issued_by || passport.birth_date || passport.registration_address) && (
              <div className="text-sm text-ink-soft">Паспорт: {passport.series} {passport.number}; {passport.issued_by}; код {passport.department_code}; выдан {dateRu(passport.issue_date)}; дата рождения {dateRu(passport.birth_date)}; {passport.birth_place}; {passport.gender}; регистрация {passport.registration_address}{passport.registration_date ? ` (${dateRu(passport.registration_date)})` : ''}</div>
            )}
            <div className="mt-1 text-sm text-ink-soft">Приёмщик: {empName(order.employee_id)}</div>
            {order.metal_price && (
              <div className="text-sm text-ink-soft">Цена металла на {dateRu(order.created_at)}: {order.metal_price}</div>
            )}
          </div>
          <Qr value={qrValue(order)} size={112} />
        </div>

        <div className={`card ${order.type === 'repair' ? 'hidden' : ''}`}>
          <h2 className="h-section">Металл и камни</h2>
          {materials.length === 0 && <p className="text-sm text-ink-soft">—</p>}
          <div className="space-y-3">
            {materials.map((m, i) => (
              <div key={m.id ?? i} className="border-b border-ink/10 pb-3 last:border-0 last:pb-0">
                <div className="font-medium">
                  {m.name || '—'} {m.proba && <span className="text-ink-soft">· проба {m.proba}</span>}
                </div>
                {m.description && <div className="text-sm text-ink-soft">{m.description}</div>}
                <div className="mt-1 text-sm">
                  <Fact label="Принято, фактич." value={m.weight_actual} />
                  <Fact label="в пересчёте на пробу" value={m.weight_converted} />
                  <Fact label="камней" value={m.stones_weight} />
                </div>
                <div className="text-sm">
                  <Fact label="Выдано с камнем" value={m.issued_with_stone} />
                  <Fact label="без камня" value={m.issued_without_stone} />
                  <Fact label="остатки металла" value={m.metal_rest} />
                  <Fact label="Израсходовано на изделие" value={m.used_on_item} />
                  <Fact label="потери" value={m.losses} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <h2 className="h-section">Работы</h2>
          <div className="space-y-2">
            {works.map((w, i) => (
              <div key={w.id ?? i} className="flex justify-between gap-3 border-b border-ink/10 pb-2 last:border-0">
                <div>
                  <div className="font-medium">{w.name || '—'}</div>
                  <div className="text-sm text-ink-soft">
                    {[w.proba && `проба ${w.proba}`, w.weight != null && `вес ${w.weight} г`, w.price_list_no && `позиция ${w.price_list_no}`, w.used_weight != null && `израсходовано ${w.used_weight} г`, w.used_sum != null && `на сумму ${w.used_sum}`].filter(Boolean).join(' · ')}
                  </div>
                </div>
                <div className="whitespace-nowrap">{money(w.price)}</div>
              </div>
            ))}
          </div>
          <div className="mt-3 space-y-1 text-right">
            <div>Итого: <b>{money(total)}</b></div>
            <div>Предоплата: {money(order.prepayment)}</div>
            <div>К доплате: <b>{money(Math.max(0, total - order.prepayment))}</b></div>
          </div>
        </div>

        {sketchUrl && (
          <div className="card">
            <h2 className="h-section">Эскиз</h2>
            <img src={sketchUrl} alt="Эскиз" className="max-h-80 rounded-md border border-ink/15" />
          </div>
        )}

        <div className="card">
          <h2 className="h-section">Действия</h2>
          <div className="flex flex-wrap gap-2">
            {order.status === 'in_progress' && <button className="btn-primary" onClick={() => setCompleting(true)}>Готов</button>}
            {order.status === 'ready' && <button className="btn-primary" onClick={() => change('issued')}>Выдан</button>}
            {(order.status === 'in_progress' || order.status === 'ready') && (
              <button className="btn-danger" onClick={() => change('refused')}>Отказ</button>
            )}
            {(order.status === 'issued' || order.status === 'refused' || order.status === 'ready') && (
              <button className="btn-ghost" onClick={() => change('in_progress')}>Вернуть в работу</button>
            )}
            {!mobile && (
              <button className="btn-brass" onClick={() => { setSelectedCopies(copyOptions); setPrintOpen(true) }}>
                Выбрать экземпляры для печати
              </button>
            )}
            <Link to={`/order/${order.id}/edit`} className="btn-ghost">Редактировать</Link>
          </div>
        </div>

        <div className="card">
          <h2 className="h-section">Комментарии</h2>
          <p className="mb-3 text-xs text-ink-soft">Видны только в программе, в квитанциях не печатаются. Можно прикрепить до 5 фото.</p>
          <ul className="mb-3 space-y-2">
            {comments.map((c) => (
              <li key={c.id} className="rounded-md bg-paper p-3 text-sm">
                <div className="whitespace-pre-wrap">{c.text}</div>
                {!!c.images?.length && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {c.images.map((image) => image.url ? (
                      <a key={image.path} href={image.url} target="_blank" rel="noreferrer" title="Открыть фото">
                        <img src={image.url} alt="Фото из комментария" loading="lazy" className="h-24 w-24 rounded-md border border-ink/15 object-cover" />
                      </a>
                    ) : <span key={image.path} className="text-xs text-danger">Фото не загрузилось</span>)}
                  </div>
                )}
                <div className="mt-1 flex items-center justify-between text-xs text-ink-soft">
                  <span>{dateTimeRu(c.created_at)}</span>
                  <button
                    className="hover:text-danger"
                    onClick={async () => {
                      if (!window.confirm('Удалить комментарий?')) return
                      await deleteComment(c.id, c.images)
                      setComments(await listComments(order.id))
                    }}
                  >
                    Удалить
                  </button>
                </div>
              </li>
            ))}
            {comments.length === 0 && <li className="text-sm text-ink-soft">Комментариев пока нет.</li>}
          </ul>
          <textarea className="input" rows={2} placeholder="Написать комментарий…" value={newComment} onChange={(e) => setNewComment(e.target.value)} />
          {commentPhotos.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {commentPhotos.map((file, index) => (
                <span key={`${file.name}-${file.lastModified}-${index}`} className="flex items-center gap-2 rounded-md bg-paper px-2 py-1 text-xs">
                  <span className="max-w-48 truncate">{file.name}</span>
                  <button type="button" className="font-bold text-danger" aria-label={`Убрать ${file.name}`} onClick={() => setCommentPhotos((current) => current.filter((_, i) => i !== index))}>×</button>
                </span>
              ))}
            </div>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            <label className="btn-ghost cursor-pointer">
              Прикрепить фото
              <input className="sr-only" type="file" accept="image/*" multiple disabled={commentBusy} onChange={(e) => {
                const selected = Array.from(e.target.files ?? [])
                if (commentPhotos.length + selected.length > 5) setError('К одному комментарию можно прикрепить не больше 5 фото')
                setCommentPhotos((current) => {
                  return [...current, ...selected].slice(0, 5)
                })
                e.currentTarget.value = ''
              }} />
            </label>
            <button className="btn-primary" disabled={commentBusy || (!newComment.trim() && !commentPhotos.length)} onClick={() => void postComment()}>
              {commentBusy ? 'Добавляю…' : 'Добавить комментарий'}
            </button>
          </div>
        </div>

        <div className="card">
          <h2 className="h-section">История</h2>
          <ul className="space-y-1 text-sm">
            {history.map((h) => (
              <li key={h.id}>
                {dateTimeRu(h.created_at)} — {h.status_from ? `${STATUS_LABEL[h.status_from as OrderStatus]} → ` : ''}
                <b>{STATUS_LABEL[h.status_to]}</b>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {printOpen && !mobile && (
        <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4" role="presentation">
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="print-copies-title"
            className="w-full max-w-md space-y-4 rounded-xl bg-white p-5 shadow-xl"
            onSubmit={(e) => {
              e.preventDefault()
              if (!selectedCopies.length) return
              setPrintCopies(selectedCopies)
              setPrintOpen(false)
              setPrintPending(true)
            }}
          >
            <div>
              <h2 id="print-copies-title" className="text-lg font-semibold">Какие экземпляры печатать?</h2>
              <p className="mt-1 text-sm text-ink-soft">Отметьте нужные копии. Можно выбрать одну или несколько.</p>
            </div>
            <div className="space-y-3">
              {copyOptions.map((copy) => (
                <label key={copy} className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={selectedCopies.includes(copy)}
                    onChange={(e) => setSelectedCopies((current) => e.target.checked
                      ? [...current, copy]
                      : current.filter((value) => value !== copy))}
                  />
                  <span>{copy}</span>
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-ghost" onClick={() => setPrintOpen(false)}>Отмена</button>
              <button type="submit" className="btn-primary" disabled={!selectedCopies.length}>Печать ({selectedCopies.length})</button>
            </div>
          </form>
        </div>
      )}

      {completing && (
        <CompleteDialog order={order} onClose={() => setCompleting(false)} onDone={() => { void load() }} />
      )}

      {/* Печатная часть: видна только при печати, только на ПК. Комментарии сюда не попадают. */}
      {!mobile && (
        <div className="hidden print:block">
          {order.type === 'repair' ? (
            <PrintReceiptBO3 order={order} employeeName={empName(order.employee_id)} copies={printCopies} />
          ) : (
            printCopies.map((label) => (
              <PrintOrderBO10
                key={label}
                order={order}
                passport={passport}
                employeeName={empName(order.employee_id)}
                label={label}
                sketchUrl={sketchUrl}
                single={printCopies.length === 1}
              />
            ))
          )}
        </div>
      )}
    </>
  )
}
