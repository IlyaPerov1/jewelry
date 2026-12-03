export const DEFAULT_READY_SMS_TEMPLATE = 'Ваш заказ №{number} готов.'

export function readySmsText(number: string, template: string) {
  return (template || DEFAULT_READY_SMS_TEMPLATE).split('{number}').join(number)
}

export function isIosDevice() {
  const ua = navigator.userAgent || ''
  return /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

export function isPhoneDevice() {
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

export function smsDraftUrl(phone: string, body: string, ios = isIosDevice()) {
  const recipient = phone.replace(/[^\d+.-]/g, '')
  if (!recipient) throw new Error('В заказе не указан корректный номер телефона')
  // Apple only documents the recipient in sms: URLs; Android accepts a prefilled body.
  return ios ? `sms:${recipient}` : `sms:${recipient}?body=${encodeURIComponent(body)}`
}
