import { useEffect, useRef, useState } from 'react'
import { Html5Qrcode } from 'html5-qrcode'

export default function QrScanner({ onResult }: { onResult: (text: string) => void }) {
  const cb = useRef(onResult)
  cb.current = onResult
  const [error, setError] = useState('')

  useEffect(() => {
    const scanner = new Html5Qrcode('qr-reader')
    scanner
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (text) => cb.current(text),
        () => {},
      )
      .catch(() => setError('Не удалось включить камеру. Разрешите доступ к камере в настройках браузера.'))
    return () => {
      scanner
        .stop()
        .then(() => scanner.clear())
        .catch(() => {})
    }
  }, [])

  return (
    <div>
      <div id="qr-reader" className="overflow-hidden rounded-lg bg-ink/90" />
      {error && <p className="mt-3 text-sm text-danger">{error}</p>}
    </div>
  )
}
