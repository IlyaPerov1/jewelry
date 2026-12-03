import { useEffect, useRef, useState } from 'react'
import { markReady } from '../lib/orderActions'
import { saveErrorMessage } from '../lib/errors'
import type { Order, OrderMaterial, OrderWork } from '../types/db'
import { orderLabel } from '../lib/format'
import { getSettings } from '../api/settings'
import { DEFAULT_READY_SMS_TEMPLATE, isIosDevice, isPhoneDevice, readySmsText, smsDraftUrl } from '../lib/sms'

type MKey = 'issued_with_stone' | 'issued_without_stone' | 'metal_rest' | 'used_on_item' | 'losses'
type WKey = 'used_weight' | 'used_sum'

const M_FIELDS: { key: MKey; label: string; group: string }[] = [
  { key: 'issued_with_stone', label: 'Готовое изделие с камнем', group: 'Выдано заказчику' },
  { key: 'issued_without_stone', label: 'Готовое изделие без камня', group: 'Выдано заказчику' },
  { key: 'metal_rest', label: 'Остатки металла', group: 'Выдано заказчику' },
  { key: 'used_on_item', label: 'На изделие', group: 'Израсходовано материала' },
  { key: 'losses', label: 'Потери', group: 'Израсходовано материала' },
]
const W_FIELDS: { key: WKey; label: string }[] = [
  { key: 'used_weight', label: 'Вес, г' },
  { key: 'used_sum', label: 'Сумма, ₽' },
]

/** Окно «Готов». Заказ на изготовление: «Выдано заказчику» и «Израсходовано материала».
 *  Ремонт (БО-3): «Израсходовано металла» — вес и сумма. */
export default function CompleteDialog({
  order, onClose, onDone,
}: { order: Order; onClose: () => void; onDone: () => void }) {
  const repair = order.type === 'repair'
  const [mRows, setMRows] = useState<OrderMaterial[]>(() => (order.order_materials ?? []).map((m) => ({ ...m })))
  const [wRows, setWRows] = useState<OrderWork[]>(() => (order.order_works ?? []).map((w) => ({ ...w })))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [smsText, setSmsText] = useState('')
  const [smsNotice, setSmsNotice] = useState('')
  const [copyDone, setCopyDone] = useState(false)
  const requestAttemptRef = useRef<{ fingerprint: string; id: string } | null>(null)
  const smsTemplateRef = useRef<Promise<{ template: string; failed: boolean }> | null>(null)

  useEffect(() => {
    if (!isPhoneDevice()) return
    smsTemplateRef.current = getSettings()
      .then((settings) => ({ template: String(settings.sms_template || DEFAULT_READY_SMS_TEMPLATE), failed: false }))
      .catch(() => ({ template: DEFAULT_READY_SMS_TEMPLATE, failed: true }))
  }, [])

  const num = (v: string) => (v === '' ? null : Number(v))
  const setM = (i: number, key: MKey, v: string) => setMRows((r) => r.map((x, k) => (k === i ? { ...x, [key]: num(v) } : x)))
  const setW = (i: number, key: WKey, v: string) => setWRows((r) => r.map((x, k) => (k === i ? { ...x, [key]: num(v) } : x)))

  async function save() {
    setBusy(true)
    setError('')
    try {
      const materials = repair ? [] : mRows
      const works = repair ? wRows : []
      const fingerprint = JSON.stringify({ materials, works })
      const requestId = requestAttemptRef.current?.fingerprint === fingerprint
        ? requestAttemptRef.current.id
        : crypto.randomUUID()
      requestAttemptRef.current = { fingerprint, id: requestId }
      await markReady(order, materials, works, requestId)
      setSaved(true)
      onDone()
      if (isPhoneDevice()) {
        const { template, failed } = await (smsTemplateRef.current ?? Promise.resolve({ template: DEFAULT_READY_SMS_TEMPLATE, failed: true }))
        const text = readySmsText(orderLabel(order), template)
        setSmsText(text)
        if (failed) setSmsNotice('Не удалось загрузить шаблон из настроек — использован стандартный текст.')
        if (isIosDevice()) {
          try {
            await navigator.clipboard.writeText(text)
            setCopyDone(true)
          } catch {
            setSmsNotice((current) => `${current ? `${current} ` : ''}Скопируйте текст кнопкой ниже.`)
          }
        }
        try {
          window.location.href = smsDraftUrl(order.phone, text)
        } catch (smsError) {
          setSmsNotice((current) => `${current ? `${current} ` : ''}${smsError instanceof Error ? smsError.message : 'Не удалось открыть приложение СМС.'}`)
        }
      }
    } catch (e) {
      setError(saveErrorMessage(e, 'Не удалось сохранить'))
      setBusy(false)
    }
  }

  const Input = ({ value, onChange }: { value: number | null | undefined; onChange: (v: string) => void }) => (
    <input className="input" type="number" step="0.01" min="0" inputMode="decimal" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
  )

  if (saved) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4">
        <div className="w-full max-w-md space-y-3 rounded-xl bg-white p-5 shadow-xl">
          <h2 className="text-xl font-bold">Заказ отмечен как готовый</h2>
          {isPhoneDevice() ? (
            <>
              <p className="text-sm text-ink-soft">{isIosDevice()
                ? copyDone
                  ? 'Текст СМС скопирован. Вставьте его в открывшемся приложении «Сообщения».'
                  : 'На iPhone текст нельзя автоматически подставить в SMS-ссылку. Скопируйте его ниже и вставьте в «Сообщениях».'
                : 'Открылся черновик СМС с номером клиента и текстом из настроек.'}</p>
              {smsText && <textarea className="input" rows={3} readOnly value={smsText} aria-label="Текст SMS" />}
              {smsNotice && <p className="text-sm text-ink-soft">{smsNotice}</p>}
              {isIosDevice() && smsText && (
                <button type="button" className="btn-ghost w-full" onClick={async () => {
                  try { await navigator.clipboard.writeText(smsText); setCopyDone(true); setSmsNotice('Текст скопирован. Вставьте его в приложении СМС.') }
                  catch { setSmsNotice('Не удалось скопировать автоматически. Нажмите и удерживайте текст выше, затем выберите «Копировать».') }
                }}>{copyDone ? 'Скопировать текст ещё раз' : 'Скопировать текст СМС'}</button>
              )}
              <button type="button" className="btn-primary w-full" onClick={() => {
                try { window.location.href = smsDraftUrl(order.phone, smsText) }
                catch (smsError) { setSmsNotice(smsError instanceof Error ? smsError.message : 'Не удалось открыть приложение СМС.') }
              }}>Открыть СМС ещё раз</button>
            </>
          ) : (
            <p className="text-sm text-ink-soft">На компьютере приложение СМС не открывается. Если нужно написать клиенту, откройте этот заказ на телефоне.</p>
          )}
          <p className="text-xs text-ink-soft">Сообщение не отправляется автоматически. Проверьте текст и нажмите «Отправить» в приложении СМС.</p>
          <button type="button" className="btn-ghost w-full" onClick={onClose}>Закрыть</button>
        </div>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-0 md:items-center md:p-4">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-auto rounded-t-xl bg-white p-5 md:rounded-xl">
        <h2 className="text-xl font-bold">Заказ {orderLabel(order)} готов</h2>
        <p className="mb-4 text-sm text-ink-soft">
          {repair ? 'Заполните графу «Израсходовано металла».' : 'Заполните графы «Выдано заказчику» и «Израсходовано материала».'} Можно оставить пустыми.
        </p>

        <div className="space-y-4">
          {repair
            ? wRows.map((w, i) => (
                <div key={w.id ?? i} className="rounded-md border border-ink/15 p-3">
                  <div className="mb-2 font-semibold">{w.name || `Строка ${i + 1}`}</div>
                  <div className="grid grid-cols-2 gap-3">
                    {W_FIELDS.map((f) => (
                      <div key={f.key}>
                        <label className="label text-xs">Израсходовано металла: {f.label}</label>
                        <Input value={w[f.key]} onChange={(v) => setW(i, f.key, v)} />
                      </div>
                    ))}
                  </div>
                </div>
              ))
            : mRows.map((m, i) => (
                <div key={m.id ?? i} className="rounded-md border border-ink/15 p-3">
                  <div className="mb-2 font-semibold">{m.name || `Строка ${i + 1}`}</div>
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                    {M_FIELDS.map((f) => (
                      <div key={f.key}>
                        <label className="label text-xs">
                          <span className="block text-[10px] uppercase tracking-wide text-brass">{f.group}</span>
                          {f.label}, г
                        </label>
                        <Input value={m[f.key]} onChange={(v) => setM(i, f.key, v)} />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
          {(repair ? wRows : mRows).length === 0 && <p className="text-sm text-ink-soft">В заказе нет строк.</p>}
        </div>

        {error && <p className="mt-3 rounded-md bg-danger-soft p-3 text-sm text-danger">{error}</p>}
        <div className="mt-5 flex gap-2">
          <button className="btn-primary" disabled={busy} onClick={save}>{busy ? 'Сохраняю…' : 'Отметить готовым'}</button>
          <button className="btn-ghost" disabled={busy} onClick={onClose}>Отмена</button>
        </div>
      </div>
    </div>
  )
}
