import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

export default function Qr({ value, size = 96 }: { value: string; size?: number }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    QRCode.toDataURL(value, { margin: 0, width: size * 3 }).then(setSrc).catch(() => setSrc(''))
  }, [value, size])
  return src ? (
    <img src={src} width={size} height={size} alt={`QR ${value}`} />
  ) : (
    <div style={{ width: size, height: size }} />
  )
}
