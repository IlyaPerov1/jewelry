/** Небольшие монохромные значки мессенджеров для печатных квитанций. */
export default function MessengerIcons() {
  return (
    <span className="messenger-icons" aria-label="WhatsApp и Viber">
      <svg viewBox="0 0 24 24" role="img" aria-label="WhatsApp">
        <path d="M20.2 11.7a8.1 8.1 0 0 1-12 7.1L3 20l1.2-5A8.1 8.1 0 1 1 20.2 11.7Z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
        <path d="M8.2 7.8c.2-.5.4-.5.7-.5h.5c.2 0 .4.1.5.4l.8 1.8c.1.2.1.4 0 .6l-.6.7c-.2.2-.2.4-.1.6.4.8 1.1 1.5 2 2 .2.1.4.1.6-.1l.8-.9c.2-.2.4-.2.6-.1l1.7.8c.3.1.4.3.4.5 0 .4-.2 1.1-.7 1.5-.5.5-1.2.7-2 .6-1.1-.1-2.5-.8-3.8-2-1.5-1.4-2.3-3-2.4-4.1-.1-.8.3-1.5.7-1.8Z" fill="currentColor" />
      </svg>
      <svg viewBox="0 0 24 24" role="img" aria-label="Viber">
        <path d="M5.2 4.3c4.2-2.3 9.4-2.3 13.6 0 1.2.7 1.9 2 2 3.4.2 2 .2 4 0 6-.1 1.4-.8 2.7-2 3.4a14.8 14.8 0 0 1-4.1 1.6l-2.4 2.5c-.5.5-1.3.1-1.3-.6v-1.5c-2.1-.1-4.1-.7-5.8-1.7-1.2-.7-1.9-2-2-3.4-.2-2-.2-4 0-6 .1-1.7.8-3 2-3.7Z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
        <path d="M8 7.5c.3-.3.8-.2 1 .2l.7 1.4c.1.3.1.6-.1.8l-.5.5c.5 1 1.3 1.8 2.3 2.3l.5-.5c.2-.2.5-.3.8-.1l1.4.7c.4.2.5.7.2 1-.4.5-1 .7-1.6.6-2.7-.4-5.5-3.2-5.9-5.9-.1-.4.3-.9.7-1Z" fill="currentColor" />
        <path d="M14.4 7.2c1.3.3 2.1 1.1 2.4 2.4M14.2 5.2c2.4.3 4.3 2.2 4.6 4.6" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    </span>
  )
}
