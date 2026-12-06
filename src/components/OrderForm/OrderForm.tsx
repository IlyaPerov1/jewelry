import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { createOrder, updateOrder, uploadSketch, type OrderInput } from '../../api/orders'
import { listEmployees } from '../../api/employees'
import { dateRu, formatPhone, itemsTotal, money, nextPhone, phoneComplete, rublesInWords } from '../../lib/format'
import { isNetworkUncertain, saveErrorMessage } from '../../lib/errors'
import type { Employee, Order, OrderMaterial, OrderStatus, OrderType, OrderWork, Passport } from '../../types/db'
import SketchBlock from './SketchBlock'
import { activeWorkshop } from '../../api/workshops'

export interface EditInit { order: Order; passport: Passport | null; sketchUrl: string | null }

const emptyMaterial = (): OrderMaterial => ({
  name: '', description: '', proba: '', weight_actual: null, weight_converted: null, stones_weight: null,
  issued_with_stone: null, issued_without_stone: null, metal_rest: null, used_on_item: null, losses: null,
})
const emptyWork = (): OrderWork => ({ name: '', proba: '', price_list_no: '', price: 0, weight: null, used_weight: null, used_sum: null })

function Txt({ value, onChange }: { value: string | null; onChange: (v: string) => void }) {
  return <input className="rt-input" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
}
function Num({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  return (
    <input
      className="rt-input text-right" type="number" step="0.01" min="0" inputMode="decimal"
      value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
    />
  )
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mt-2 flex items-end gap-2">
      <span className="shrink-0 text-base">{label}</span>
      {children}
    </div>
  )
}

export default function OrderForm({ type, edit }: { type: OrderType; edit?: EditInit }) {
  const workshop = activeWorkshop()
  const nav = useNavigate()
  const o = edit?.order
  const [employees, setEmployees] = useState<Employee[]>([])
  const [customer, setCustomer] = useState(o?.customer_name ?? '')
  const [phone, setPhone] = useState(o ? formatPhone(o.phone) : '+7')
  const [address, setAddress] = useState(o?.address ?? '')
  const [pSeries, setPSeries] = useState(edit?.passport?.series ?? '')
  const [pNumber, setPNumber] = useState(edit?.passport?.number ?? '')
  const passportNumberRef = useRef<HTMLInputElement>(null)
  const [passport, setPassport] = useState<Passport>(edit?.passport ?? { series: '', number: '', issued_by: '', department_code: '', issue_date: '', birth_date: '', birth_place: '', gender: '', registration_address: '', registration_date: '' })
  const [division, setDivision] = useState(o?.division ?? '')
  const [serviceCode, setServiceCode] = useState(o?.service_code ?? '')
  const [metalPrice, setMetalPrice] = useState(o?.metal_price ?? '')
  const [dueDate, setDueDate] = useState(o?.due_date ?? '')
  const [createdAt, setCreatedAt] = useState(o?.created_at?.slice(0,10) ?? new Date().toLocaleDateString('sv-SE'))
  const [sealedAt, setSealedAt] = useState(o?.sealed_at ?? '')
  const [status, setStatus] = useState<OrderStatus>(o?.status ?? 'in_progress')
  const [employeeId, setEmployeeId] = useState(o?.employee_id ?? '')
  const [pbDecision, setPbDecision] = useState<'none' | 'required' | 'refused'>(o?.pb_decision ?? (o?.requires_pb ? 'required' : 'none'))
  const [prepayment, setPrepayment] = useState(o?.prepayment ?? 0)
  const [materials, setMaterials] = useState<OrderMaterial[]>(
    o?.order_materials?.length ? o.order_materials.map((m) => ({ ...m })) : [emptyMaterial()],
  )
  const [works, setWorks_] = useState<OrderWork[]>(
    o?.order_works?.length ? o.order_works.map((w) => ({ ...w })) : [emptyWork()],
  )
  const [sketchMode, setSketchMode] = useState<'photo' | 'blank'>(o?.sketch_path ? 'photo' : 'blank')
  const [sketchFile, setSketchFile] = useState<File | null>(null)
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [uncertainCreate, setUncertainCreate] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const retryingRef = useRef(false)
  const requestAttemptRef = useRef<{ fingerprint: string; id: string } | null>(null)
  const uploadedSketchRef = useRef<{ file: File; path: string; uploaded: boolean } | null>(null)

  useEffect(() => {
    listEmployees().then((list) => {
      // при редактировании ответственный мог быть удалён — оставляем его в списке
      if (o?.employee_id && !list.some((e) => e.id === o.employee_id)) {
        listEmployees(true).then((all) => setEmployees(all.filter((e) => e.id === o.employee_id || !e.deleted_at)))
      } else setEmployees(list)
    }).catch((e) => setError(e.message))
  }, [o?.employee_id])

  const showDone = !!o && o.status !== 'in_progress' // графы выдачи доступны, когда заказ уже «Готов»
  const total = itemsTotal(works)
  const rest = Math.max(0, total - (prepayment || 0))
  const setM = (i: number, patch: Partial<OrderMaterial>) => setMaterials((r) => r.map((x, k) => (k === i ? { ...x, ...patch } : x)))
  const setW = (i: number, patch: Partial<OrderWork>) => setWorks_((r) => r.map((x, k) => (k === i ? { ...x, ...patch } : x)))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (uncertainCreate && !retryingRef.current) return
    retryingRef.current = false
    setError('')
    if (!customer.trim()) return setError('Укажите заказчика')
    if (!phoneComplete(phone)) return setError('Введите телефон полностью')
    if (!employeeId) return setError('Выберите приёмщика (ответственного сотрудника)')

    const repair = type === 'repair'
    const cleanM = repair
      ? o?.order_materials ?? [] // у ремонта строк металла нет; старые не трогаем
      : materials.filter((m) =>
          m.name.trim() || m.description?.trim() || m.proba?.trim() || m.weight_actual != null || m.weight_converted != null || m.stones_weight != null || m.losses != null)
    const cleanW = works.filter((w) => w.name.trim() || w.price || (repair && w.weight != null))
    if (cleanM.length === 0 && cleanW.length === 0) return setError('Заполните хотя бы одну строку металла или работ')
    if (total > 0 && prepayment > total) return setError('Предоплата больше итоговой суммы')

    setBusy(true)
    try {
      let sketchPath: string | null = sketchMode === 'photo' ? o?.sketch_path ?? null : null
      if (sketchMode === 'photo' && sketchFile) {
        if (uploadedSketchRef.current?.file !== sketchFile) {
          uploadedSketchRef.current = { file: sketchFile, path: `sketches/${crypto.randomUUID()}.jpg`, uploaded: false }
        }
        const upload = uploadedSketchRef.current
        sketchPath = upload.path
        if (!upload.uploaded) {
          await uploadSketch(sketchFile, upload.path)
          upload.uploaded = true
        }
      }

      const base: OrderInput = {
        customer_name: customer.trim(),
        phone,
        address: address.trim(),
        division: division.trim(),
        service_code: serviceCode.trim(),
        metal_price: metalPrice.trim(),
        employee_id: employeeId,
        requires_pb: type === 'custom' && pbDecision === 'required',
        pb_decision: type === 'custom' ? pbDecision : 'none',
        sketch_type: sketchPath ? 'photo' : 'blank',
        sketch_path: sketchPath,
        prepayment: prepayment || 0,
        due_date: dueDate,
        created_at: createdAt,
        // Keep the legacy database value unchanged; the form no longer asks for a separate handover date.
        issued_at: o?.issued_at ?? null,
        sealed_at: sealedAt || null,
        status,
        revision: o?.revision,
        passport_data: (!edit || edit.passport) ? { ...passport, series: pSeries.trim(), number: pNumber.trim() } : undefined,
      }
      if (!edit || edit.passport) {
        base.passport_series = pSeries.trim()
        base.passport_number = pNumber.trim()
      }

      const fingerprint = JSON.stringify({ base, cleanM, cleanW, comment: edit ? '' : comment })
      if (!edit && uncertainCreate && requestAttemptRef.current?.fingerprint !== fingerprint) {
        throw new Error('Для защиты от дубля не меняйте данные после неопределённого ответа. Повторите исходное сохранение.')
      }
      const requestId = requestAttemptRef.current?.fingerprint === fingerprint
        ? requestAttemptRef.current.id
        : crypto.randomUUID()
      requestAttemptRef.current = { fingerprint, id: requestId }

      if (edit && o) {
        await updateOrder(o.id, base, cleanM, cleanW, requestId)
        nav(`/order/${o.id}`)
      } else {
        const res = await createOrder({ ...base, type }, cleanM, cleanW, comment, requestId)
        setUncertainCreate(false)
        nav(`/order/${res.id}`)
      }
    } catch (err) {
      if (!edit) setUncertainCreate(isNetworkUncertain(err))
      setError(saveErrorMessage(err, 'Не удалось сохранить'))
      setBusy(false)
    }
  }

  const repairForm = type === 'repair'
  const unnumbered = type === 'unnumbered'
  const title = repairForm ? 'КВИТАНЦИЯ' : 'НАРЯД-ЗАКАЗ'
  const headDate = dateRu(o ? o.created_at : new Date().toISOString())

  return (
    <form ref={formRef} onSubmit={submit} className="space-y-4">
      <div className="card space-y-5 !p-5 md:!p-6">
        {/* ---------- Шапка бланка ---------- */}
        <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
          <div>
            <div className="leading-snug">
              <b className="text-lg">Ювелирика</b>
              <div>ИНН 325003569395, ОГРН 313325611600139</div>
              <div>{workshop?.address || 'г. Брянск, ул. Емлютина, 37'}</div>
              <div>Тел.: 8 (910) 337-65-51</div>
            </div>
            <Field label={`Актуальная цена металла на ${headDate}:`}>
              <input className="rt-line flex-1" value={metalPrice} onChange={(e) => setMetalPrice(e.target.value)} />
            </Field>
            <h1 className="mt-4 text-2xl font-bold">
              {title} {unnumbered ? <b>Б/Н</b> : <>№ <span className="text-ink-soft">{o ? (o.number || 'Б/Н') : 'присваивается при сохранении'}</span></>}
            </h1>
            {repairForm && <div className="text-sm font-semibold text-ink-soft">Серия СР</div>}
            <Field label="Заказчик">
              <input className="rt-line flex-1 text-lg" value={customer} onChange={(e) => setCustomer(e.target.value)} />
            </Field>
            <Field label="Адрес">
              <input className="rt-line flex-1" value={address} onChange={(e) => setAddress(e.target.value)} />
            </Field>
            <Field label="Телефон">
              <input className="rt-line w-56" inputMode="tel" value={phone} onChange={(e) => setPhone(nextPhone(phone, e.target.value))} />
            </Field>
            <div className="mt-2 flex flex-wrap items-end gap-2 text-sm text-ink-soft">
              <span>Паспорт (в квитанции не печатается): серия</span>
              <input className="rt-line w-20" inputMode="numeric" maxLength={10} value={pSeries} onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '')
                if (digits.length > 4) {
                  setPSeries(digits.slice(0, 4))
                  setPNumber(digits.slice(4, 10))
                  passportNumberRef.current?.focus()
                } else {
                  setPSeries(digits)
                  if (digits.length === 4 && pSeries.length < 4) passportNumberRef.current?.focus()
                }
              }} />
              <span>номер</span>
              <input ref={passportNumberRef} className="rt-line w-28" inputMode="numeric" maxLength={6} value={pNumber} onChange={(e) => setPNumber(e.target.value.replace(/\D/g, '').slice(0, 6))} />
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-4">
              {([['Кем выдан', 'issued_by'], ['Код подразделения', 'department_code'], ['Дата выдачи паспорта', 'issue_date'], ['Дата рождения', 'birth_date'], ['Место рождения', 'birth_place'], ['Пол', 'gender'], ['Адрес регистрации', 'registration_address'], ['Дата регистрации', 'registration_date']] as const).map(([label, key]) => <label key={key} className="text-xs text-ink-soft">{label}<input className="input mt-1" type={key.includes('date') ? 'date' : 'text'} value={passport[key] ?? ''} onChange={(e) => setPassport({ ...passport, [key]: e.target.value })} /></label>)}
            </div>
          </div>

          <div>
            <div className="mb-1 text-right text-xs text-ink-soft">
              {repairForm ? <>1 экз. Квитанция<br />2 экз. Копия квитанции</> : <>Утверждено Минфином России<br />письмо от 20.04.95г. № 16-00-30-33</>}
            </div>
            <table className="rt">
              <tbody>
                {repairForm ? (
                  <tr><td className="px-2 py-1.5">Форма</td><td className="px-2 text-center font-bold">БО-3</td></tr>
                ) : (
                  <>
                    <tr><td className="px-2 py-1.5">Форма <b>БО-10</b> по ОКУД</td><td className="px-2 text-center font-bold">0790028</td></tr>
                    <tr><td className="px-2 py-1.5">Подразделение</td><td><Txt value={division} onChange={setDivision} /></td></tr>
                    <tr><td className="px-2 py-1.5">Код услуги</td><td><Txt value={serviceCode} onChange={setServiceCode} /></td></tr>
                  </>
                )}
                <tr><td className="px-2 py-1.5">Дата приема заказа</td><td><input className="rt-input" type="date" value={createdAt} onChange={(e) => setCreatedAt(e.target.value)} /></td></tr>
                <tr>
                  <td className="px-2 py-1.5">Дата выполнения</td>
                  <td><input className="rt-input" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></td>
                </tr>
                <tr><td className="px-2 py-1.5">Дата опробирования</td><td><input className="rt-input" type="date" value={sealedAt} onChange={(e) => setSealedAt(e.target.value)} /></td></tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* ---------- Металл и камни ---------- */}
        {!repairForm && (
        <div>
          {!showDone && (
            <p className="mb-1 text-xs text-ink-soft">
              Серые графы заполняются позже, когда вы нажмёте «Готов». Потери можно указать сразу.
            </p>
          )}
          <div className="overflow-x-auto">
            <table className="rt" style={{ minWidth: 980 }}>
              <colgroup>
                <col style={{ width: '15%' }} /><col style={{ width: '17%' }} /><col style={{ width: '6%' }} />
                {Array.from({ length: 8 }, (_, i) => <col key={i} style={{ width: '7.8%' }} />)}
                <col style={{ width: 32 }} />
              </colgroup>
              <thead>
                <tr>
                  <th rowSpan={4}>Наименование металла и камней</th>
                  <th rowSpan={4}>Описание ценностей и дефектов</th>
                  <th rowSpan={4}>Проба</th>
                  <th colSpan={8}>Вес в граммах</th>
                  <th rowSpan={4} className="rt-x"></th>
                </tr>
                <tr>
                  <th colSpan={3}>Принято от заказчика</th>
                  <th colSpan={3} className={showDone ? '' : 'rt-muted'}>Выдано заказчику</th>
                  <th colSpan={2} className={showDone ? '' : 'rt-muted'}>Израсходовано материала</th>
                </tr>
                <tr>
                  <th colSpan={2}>Металла</th>
                  <th rowSpan={2}>Камней</th>
                  <th colSpan={2} className={showDone ? '' : 'rt-muted'}>Готовых изделий</th>
                  <th rowSpan={2} className={showDone ? '' : 'rt-muted'}>Остатки металла</th>
                  <th rowSpan={2} className={showDone ? '' : 'rt-muted'}>На изделие</th>
                  <th rowSpan={2} className={showDone ? '' : 'rt-muted'}>Потери</th>
                </tr>
                <tr>
                  <th>Фактич. (лигатурн.)</th>
                  <th>В пересчете на пробу</th>
                  <th className={showDone ? '' : 'rt-muted'}>С камнем</th>
                  <th className={showDone ? '' : 'rt-muted'}>Без камня</th>
                </tr>
              </thead>
              <tbody>
                {materials.map((m, i) => (
                  <tr key={m.id ?? `n${i}`}>
                    <td><Txt value={m.name} onChange={(v) => setM(i, { name: v })} /></td>
                    <td><Txt value={m.description} onChange={(v) => setM(i, { description: v })} /></td>
                    <td><Txt value={m.proba} onChange={(v) => setM(i, { proba: v })} /></td>
                    <td><Num value={m.weight_actual} onChange={(v) => setM(i, { weight_actual: v })} /></td>
                    <td><Num value={m.weight_converted} onChange={(v) => setM(i, { weight_converted: v })} /></td>
                    <td><Num value={m.stones_weight} onChange={(v) => setM(i, { stones_weight: v })} /></td>
                    {(['issued_with_stone', 'issued_without_stone', 'metal_rest', 'used_on_item', 'losses'] as const).map((k) =>
                      (showDone || k === 'losses') ? (
                        <td key={k}><Num value={m[k]} onChange={(v) => setM(i, { [k]: v } as Partial<OrderMaterial>)} /></td>
                      ) : (
                        <td key={k} className="rt-muted"></td>
                      ),
                    )}
                    <td className="rt-x">
                      {materials.length > 1 && (
                        <button type="button" className="rt-x-btn" title="Удалить строку" onClick={() => setMaterials((r) => r.filter((_, k) => k !== i))}>×</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" className="mt-2 text-sm font-medium text-brand hover:underline" onClick={() => setMaterials((r) => [...r, emptyMaterial()])}>
            + Добавить строку
          </button>
        </div>
        )}

        {/* ---------- Работы, оплата, эскиз ---------- */}
        {repairForm ? (
          <div className="space-y-4">
            {!showDone && <p className="text-xs text-ink-soft">Серая графа («Израсходовано металла») заполняется позже, когда вы нажмёте «Готов».</p>}
            <div className="overflow-x-auto">
              <table className="rt" style={{ minWidth: 760 }}>
                <colgroup>
                  <col style={{ width: '38%' }} /><col style={{ width: '10%' }} /><col style={{ width: '11%' }} /><col style={{ width: '15%' }} />
                  <col style={{ width: '11%' }} /><col style={{ width: '15%' }} /><col style={{ width: 32 }} />
                </colgroup>
                <thead>
                  <tr>
                    <th rowSpan={2}>Наименование работ, описание ценностей и дефектов</th>
                    <th rowSpan={2}>Проба</th><th rowSpan={2}>Вес</th><th rowSpan={2}>Сумма</th>
                    <th colSpan={2} className={showDone ? '' : 'rt-muted'}>Израсходовано металла</th>
                    <th rowSpan={2} className="rt-x"></th>
                  </tr>
                  <tr><th className={showDone ? '' : 'rt-muted'}>Вес</th><th className={showDone ? '' : 'rt-muted'}>Сумма</th></tr>
                </thead>
                <tbody>
                  {works.map((w, i) => (
                    <tr key={w.id ?? `n${i}`}>
                      <td><Txt value={w.name} onChange={(v) => setW(i, { name: v })} /></td>
                      <td><Txt value={w.proba} onChange={(v) => setW(i, { proba: v })} /></td>
                      <td><Num value={w.weight ?? null} onChange={(v) => setW(i, { weight: v })} /></td>
                      <td><Num value={w.price || null} onChange={(v) => setW(i, { price: v ?? 0 })} /></td>
                      {showDone ? (
                        <>
                          <td><Num value={w.used_weight ?? null} onChange={(v) => setW(i, { used_weight: v })} /></td>
                          <td><Num value={w.used_sum ?? null} onChange={(v) => setW(i, { used_sum: v })} /></td>
                        </>
                      ) : (
                        <><td className="rt-muted"></td><td className="rt-muted"></td></>
                      )}
                      <td className="rt-x">
                        {works.length > 1 && (
                          <button type="button" className="rt-x-btn" title="Удалить строку" onClick={() => setWorks_((r) => r.filter((_, k) => k !== i))}>×</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-start justify-between gap-4">
              <button type="button" className="text-sm font-medium text-brand hover:underline" onClick={() => setWorks_((r) => [...r, emptyWork()])}>
                + Добавить строку
              </button>
              <div className="rounded-md border-2 border-ink/70 px-4 py-2 font-bold">Итого: {money(total)}</div>
            </div>
            <div className="grid gap-5 lg:grid-cols-2">
              <p className="text-xs text-ink-soft">В квитанции печатается согласие на рекламные SMS-рассылки с пустой клеткой для отметки заказчиком.</p>
              <div className="space-y-3">
                <div>
                  <div className="label">Деньги в сумме получил (предоплата), ₽</div>
                  <input className="input" type="number" min="0" step="0.01" inputMode="decimal" value={prepayment || ''} onChange={(e) => setPrepayment(Number(e.target.value))} />
                  {prepayment > 0 && <div className="mt-1 text-xs text-ink-soft">{rublesInWords(prepayment)}</div>}
                  <div className="mt-1 text-sm">К доплате: <b>{money(rest)}</b></div>
                </div>
                <div>
                  <div className="label">Приёмщик</div>
                  <select className="input" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
                    <option value="">Выберите сотрудника</option>
                    {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                  </select>
                  {employees.length === 0 && <p className="mt-1 text-xs text-danger">Сначала добавьте сотрудников в «Настройках».</p>}
                </div>
              </div>
            </div>
          </div>
        ) : (
        <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr_1fr]">
          <div>
            <table className="rt">
              <colgroup><col style={{ width: '44%' }} /><col style={{ width: '16%' }} /><col style={{ width: '17%' }} /><col style={{ width: '23%' }} /><col style={{ width: 32 }} /></colgroup>
              <thead>
                <tr>
                  <th>Наименование работ и видов доплат</th><th>Заданная проба</th><th>№ позиции по прейск.</th><th>Стоимость работ</th>
                  <th className="rt-x"></th>
                </tr>
              </thead>
              <tbody>
                {works.map((w, i) => (
                  <tr key={w.id ?? `n${i}`}>
                    <td><Txt value={w.name} onChange={(v) => setW(i, { name: v })} /></td>
                    <td><Txt value={w.proba} onChange={(v) => setW(i, { proba: v })} /></td>
                    <td><Txt value={w.price_list_no} onChange={(v) => setW(i, { price_list_no: v })} /></td>
                    <td><Num value={w.price || null} onChange={(v) => setW(i, { price: v ?? 0 })} /></td>
                    <td className="rt-x">
                      {works.length > 1 && (
                        <button type="button" className="rt-x-btn" title="Удалить строку" onClick={() => setWorks_((r) => r.filter((_, k) => k !== i))}>×</button>
                      )}
                    </td>
                  </tr>
                ))}
                <tr>
                  <td colSpan={3} className="!border-0 pr-3 text-right font-bold">ИТОГО</td>
                  <td className="px-2 py-2 text-right font-bold">{money(total)}</td>
                  <td className="rt-x"></td>
                </tr>
              </tbody>
            </table>
            <button type="button" className="mt-2 text-sm font-medium text-brand hover:underline" onClick={() => setWorks_((r) => [...r, emptyWork()])}>
              + Добавить работу
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <div className="label">Перечисленные ценности и деньги (предоплата), ₽</div>
              <input
                className="input" type="number" min="0" step="0.01" inputMode="decimal"
                value={prepayment || ''} onChange={(e) => setPrepayment(Number(e.target.value))}
              />
              {prepayment > 0 && <div className="mt-1 text-xs text-ink-soft">{rublesInWords(prepayment)}</div>}
              <div className="mt-1 text-sm">К доплате: <b>{money(rest)}</b></div>
            </div>
            <div>
              <div className="label">Получил (приёмщик)</div>
              <select className="input" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
                <option value="">Выберите сотрудника</option>
                {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
              {employees.length === 0 && <p className="mt-1 text-xs text-danger">Сначала добавьте сотрудников в «Настройках».</p>}
            </div>
            {type === 'custom' && (
              <fieldset className="space-y-2">
                <legend className="label">Опробирование</legend>
                {([
                  ['none', 'Не указывать'],
                  ['required', 'Пробирная палата'],
                  ['refused', 'Отказ от опробирования'],
                ] as const).map(([value, label]) => (
                  <label key={value} className="flex items-center gap-2">
                    <input type="radio" name="pb-decision" className="h-4 w-4 accent-[#0E4D4A]" checked={pbDecision === value} onChange={() => setPbDecision(value)} />
                    {label}
                  </label>
                ))}
                {pbDecision === 'refused' && <p className="text-xs text-ink-soft">В квитанции появится отдельная строка для подписи клиента.</p>}
              </fieldset>
            )}
          </div>
          {edit && <label className="block md:max-w-xs"><span className="label">Статус заказа</span><select className="input" value={status} onChange={(e) => setStatus(e.target.value as OrderStatus)}><option value="in_progress">В работе</option><option value="ready">Готов</option><option value="issued">Выдан</option><option value="refused">Отказ</option></select></label>}

          <div className="border-ink/60 lg:border-l-2 lg:pl-4">
            <div className="mb-2 font-bold">Эскиз</div>
            <SketchBlock mode={sketchMode} file={sketchFile} existingUrl={edit?.sketchUrl} onMode={setSketchMode} onFile={setSketchFile} />
          </div>
        </div>
        )}
      </div>

      {!edit && (
        <div className="card">
          <label className="label">Комментарий (виден только в программе, в квитанции не печатается)</label>
          <textarea className="input" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} />
        </div>
      )}

      {error && <p className="rounded-md bg-danger-soft p-3 text-sm text-danger">{error}</p>}
      <div className="flex gap-2">
        <button className="btn-primary md:px-10" disabled={busy}>
          {busy ? 'Сохраняю…' : edit ? 'Сохранить изменения' : 'Создать заказ'}
        </button>
        {edit && <button type="button" className="btn-ghost" onClick={() => nav(`/order/${o!.id}`)}>Отмена</button>}
      </div>
      {uncertainCreate && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/60 p-4" role="presentation">
          <div className="w-full max-w-md space-y-3 rounded-xl bg-white p-5 shadow-xl" role="alertdialog" aria-modal="true" aria-labelledby="uncertain-save-title">
            <h2 id="uncertain-save-title" className="text-lg font-semibold">Не пришёл ответ о сохранении</h2>
            <p className="text-sm text-ink-soft">Чтобы не создать дубль, форма заблокирована. Повторная попытка проверит тот же запрос и не создаст второй заказ.</p>
            <button type="button" className="btn-primary" disabled={busy} onClick={() => { retryingRef.current = true; formRef.current?.requestSubmit() }}>
              {busy ? 'Проверяю сохранение…' : 'Безопасно проверить ещё раз'}
            </button>
          </div>
        </div>
      )}
    </form>
  )
}
