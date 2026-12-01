import { useCallback, useEffect, useState } from 'react'
import { addEmployee, deleteEmployee, listEmployees, renameEmployee } from '../api/employees'
import { getSettings, setSetting } from '../api/settings'
import { changePassword } from '../api/auth'
import type { Employee } from '../types/db'

export default function SettingsPage() {
  const [employees, setEmployees] = useState<Employee[]>([])
  const [newName, setNewName] = useState('')
  const [address, setAddress] = useState('')
  const [hours, setHours] = useState('')
  const [sms, setSms] = useState('')
  const [startRepair, setStartRepair] = useState('')
  const [startCustom, setStartCustom] = useState('')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const [e, s] = await Promise.all([listEmployees(), getSettings()])
      setEmployees(e)
      setAddress(String(s.address ?? ''))
      setHours(String(s.work_hours ?? ''))
      setSms(String(s.sms_template ?? ''))
      setStartRepair(String(s.order_start_repair ?? s.order_start ?? '1'))
      setStartCustom(String(s.order_start_custom ?? s.order_start ?? '1'))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки')
    }
  }, [])
  useEffect(() => { load() }, [load])

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setMsg(''); setError('')
    try { await fn(); setMsg(ok); await load() } catch (e) { setError(e instanceof Error ? e.message : 'Ошибка') }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Настройки</h1>
      {msg && <p className="rounded-md bg-brand-soft p-3 text-sm text-brand-dark">{msg}</p>}
      {error && <p className="rounded-md bg-danger-soft p-3 text-sm text-danger">{error}</p>}

      <section className="card">
        <h2 className="h-section">Сотрудники</h2>
        <ul className="mb-3 space-y-2">
          {employees.map((e) => (
            <li key={e.id} className="flex items-center gap-2">
              <input
                className="input"
                defaultValue={e.name}
                onBlur={(ev) => {
                  const v = ev.target.value.trim()
                  if (v && v !== e.name) run(() => renameEmployee(e.id, v), 'Имя сохранено')
                }}
              />
              <button
                className="btn-danger"
                onClick={() => window.confirm(`Удалить сотрудника «${e.name}»? В старых заказах имя сохранится.`) && run(() => deleteEmployee(e.id), 'Сотрудник удалён')}
              >
                Удалить
              </button>
            </li>
          ))}
          {employees.length === 0 && <li className="text-sm text-ink-soft">Сотрудников пока нет. Добавьте первого.</li>}
        </ul>
        <form
          className="flex gap-2"
          onSubmit={(e) => { e.preventDefault(); if (newName.trim()) { run(() => addEmployee(newName.trim()), 'Сотрудник добавлен'); setNewName('') } }}
        >
          <input className="input" placeholder="ФИО нового сотрудника" value={newName} onChange={(e) => setNewName(e.target.value)} />
          <button className="btn-primary">Добавить</button>
        </form>
      </section>

      <section className="card space-y-3">
        <h2 className="h-section">Мастерская</h2>
        <div>
          <label className="label">Адрес</label>
          <input className="input" value={address} onChange={(e) => setAddress(e.target.value)} />
        </div>
        <div>
          <label className="label">Время работы</label>
          <input className="input" value={hours} onChange={(e) => setHours(e.target.value)} />
        </div>
        {([
          ['Счёт квитанций на ремонт (БО-3) начинается с', startRepair, setStartRepair],
          ['Счёт наряд-заказов на изготовление (БО-10) начинается с', startCustom, setStartCustom],
        ] as const).map(([label, value, setValue]) => (
          <div key={label}>
            <label className="label">{label}</label>
            <input
              className="input md:max-w-xs" inputMode="numeric" placeholder="009619"
              value={value} onChange={(e) => setValue(e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
            <p className="mt-1 text-xs text-ink-soft">
              Дальше номера идут сами: {String(Number(value) || 1).padStart(6, '0')}, {String((Number(value) || 1) + 1).padStart(6, '0')}… Всегда 6 цифр.
            </p>
          </div>
        ))}
        <div>
          <label className="label">Шаблон SMS (номер заказа подставится вместо {'{number}'})</label>
          <textarea className="input" rows={3} value={sms} onChange={(e) => setSms(e.target.value)} />
        </div>
        <button
          className="btn-primary"
          onClick={() => run(async () => {
            await setSetting('address', address)
            await setSetting('work_hours', hours)
            await setSetting('sms_template', sms)
            await setSetting('order_start_repair', Math.max(1, Number(startRepair) || 1))
            await setSetting('order_start_custom', Math.max(1, Number(startCustom) || 1))
          }, 'Настройки сохранены')}
        >
          Сохранить
        </button>
      </section>

      <section className="card space-y-3">
        <h2 className="h-section">Пароль мастерской</h2>
        <input className="input md:max-w-sm" type="password" placeholder="Новый пароль (не короче 8 символов)" value={password} onChange={(e) => setPassword(e.target.value)} />
        <button
          className="btn-ghost"
          disabled={password.length < 8}
          onClick={() => run(async () => { await changePassword(password); setPassword('') }, 'Пароль изменён')}
        >
          Сменить пароль
        </button>
      </section>
    </div>
  )
}
