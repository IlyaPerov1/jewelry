export const money = (n: number) =>
  new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2 }).format(n || 0)

export const dateRu = (s?: string | null) => (s ? new Date(s).toLocaleDateString('ru-RU') : '—')

export const dateTimeRu = (s: string) =>
  new Date(s).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export const itemsTotal = (items: { price: number }[]) =>
  items.reduce((a, i) => a + (Number(i.price) || 0), 0)

// Сегодняшняя дата в формате YYYY-MM-DD по локальному времени
export const todayISO = () => new Date().toLocaleDateString('sv-SE')

// Сумма прописью: 1500 → «Одна тысяча пятьсот рублей 00 коп.»
const U = ['', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять', 'десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать']
const UF = ['', 'одна', 'две']
const T = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто']
const H = ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот']

function plural(n: number, f: [string, string, string]) {
  const m = n % 100
  if (m >= 11 && m <= 19) return f[2]
  const d = n % 10
  if (d === 1) return f[0]
  if (d >= 2 && d <= 4) return f[1]
  return f[2]
}
function triple(n: number, fem: boolean) {
  const w: string[] = [H[Math.floor(n / 100)]]
  const r = n % 100
  if (r < 20) w.push(fem && r < 3 ? UF[r] : U[r])
  else {
    w.push(T[Math.floor(r / 10)])
    const u = r % 10
    w.push(fem && u < 3 ? UF[u] : U[u])
  }
  return w.filter(Boolean).join(' ')
}
export function rublesInWords(value: number) {
  const rub = Math.floor(value)
  const kop = Math.round((value - rub) * 100)
  const mill = Math.floor(rub / 1_000_000)
  const th = Math.floor(rub / 1000) % 1000
  const rest = rub % 1000
  const parts: string[] = []
  if (mill) parts.push(triple(mill, false), plural(mill, ['миллион', 'миллиона', 'миллионов']))
  if (th) parts.push(triple(th, true), plural(th, ['тысяча', 'тысячи', 'тысяч']))
  if (rest) parts.push(triple(rest, false))
  if (rub === 0) parts.push('ноль')
  parts.push(plural(rub, ['рубль', 'рубля', 'рублей']))
  const s = parts.filter(Boolean).join(' ')
  return `${s.charAt(0).toUpperCase()}${s.slice(1)} ${String(kop).padStart(2, '0')} коп.`
}

// ---------- Телефон: всегда +7 (XXX) XXX-XX-XX ----------
const digitsOf = (v: string) => v.replace(/\D/g, '')

export function formatPhone(v: string) {
  let d = digitsOf(v)
  if (d.startsWith('7') || d.startsWith('8')) d = d.slice(1)
  d = d.slice(0, 10)
  let out = '+7'
  if (d.length > 0) out += ' (' + d.slice(0, 3)
  if (d.length >= 3) out += ')'
  if (d.length > 3) out += ' ' + d.slice(3, 6)
  if (d.length > 6) out += '-' + d.slice(6, 8)
  if (d.length > 8) out += '-' + d.slice(8, 10)
  return out
}

// Учитывает удаление символов-разделителей: если стёрли «)» или «-», убираем последнюю цифру
export function nextPhone(prev: string, next: string) {
  if (next.length < prev.length && digitsOf(next) === digitsOf(prev)) {
    return formatPhone(digitsOf(prev).slice(0, -1))
  }
  return formatPhone(next)
}
export const phoneComplete = (v: string) => digitsOf(v).length === 11

// Значение QR-кода: R-009619 (ремонт) или Z-009619 (изготовление), т.к. номера у типов независимы
export const orderLabel = (o: { type: string; number: string | null }) => o.number || 'Б/Н'
export const qrValue = (o: { id?: string; type: string; number: string | null }) =>
  o.number ? `${o.type === 'repair' ? 'R' : 'Z'}-${o.number}` : `N-${o.id ?? ''}`
