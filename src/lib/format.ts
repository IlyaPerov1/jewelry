export const money = (n: number) =>
  new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2 }).format(n || 0)

export const dateRu = (s?: string | null) => (s ? new Date(s).toLocaleDateString('ru-RU') : '—')

export const dateTimeRu = (s: string) =>
  new Date(s).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export const itemsTotal = (items: { price: number }[]) =>
  items.reduce((a, i) => a + (Number(i.price) || 0), 0)

// Сегодняшняя дата в формате YYYY-MM-DD по локальному времени
export const todayISO = () => new Date().toLocaleDateString('sv-SE')
