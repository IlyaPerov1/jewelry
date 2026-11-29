// Заглушка SMS: пока только лог в консоль. Позже сюда можно подключить реальный SMS-сервис.
export function sendReadySms(phone: string, number: string, template: string) {
  const text = (template || 'Ваш заказ №{number} готов.').split('{number}').join(number)
  console.log(`[SMS-заглушка] → ${phone}: ${text}`)
}
