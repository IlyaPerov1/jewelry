export function isNetworkUncertain(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '')
  return error instanceof TypeError || /failed to fetch|network|timeout|timed out|не ответил|соединен|vpn/i.test(message)
}

export function saveErrorMessage(error: unknown, fallback: string): string {
  const message = error instanceof Error ? error.message : String(error ?? '')
  if (message.includes('ORDER_CONFLICT')) {
    return 'Этот заказ уже изменил коллега. Ваши данные остались в форме, но не были записаны поверх его изменений. Обновите заказ перед повторным сохранением.'
  }
  if (message.includes('ORDER_VERSION_REQUIRED')) {
    return 'Эта версия приложения устарела. Обновите страницу, чтобы безопасно продолжить работу.'
  }
  if (message.includes('ORDER_NOT_FOUND')) return 'Заказ не найден в выбранной мастерской. Переключите мастерскую и откройте заказ заново.'
  if (/create_order_v2|save_order_v2|complete_order_v2|change_order_status_v2|schema cache/i.test(message)) {
    return 'Обновление базы ещё не завершено. Данные не были сохранены; повторите попытку после обновления.'
  }
  if (isNetworkUncertain(error)) {
    return 'Не удалось получить ответ от базы. Сохранение не подтверждено; проверьте интернет или VPN и повторите попытку.'
  }
  return message || fallback
}
