import { useEffect, useState } from 'react'

interface Props {
  mode: 'photo' | 'blank'
  file: File | null
  existingUrl?: string | null
  onMode: (m: 'photo' | 'blank') => void
  onFile: (f: File | null) => void
}

export default function SketchBlock({ mode, file, existingUrl, onMode, onFile }: Props) {
  const [preview, setPreview] = useState('')
  useEffect(() => {
    if (!file) return setPreview('')
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const shown = preview || (mode === 'photo' ? existingUrl : '') || ''

  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-2">
        <button type="button" onClick={() => onMode('photo')} className={mode === 'photo' ? 'btn-primary' : 'btn-ghost'}>
          Прикрепить фото
        </button>
        <button type="button" onClick={() => { onMode('blank'); onFile(null) }} className={mode === 'blank' ? 'btn-primary' : 'btn-ghost'}>
          Место под рисунок
        </button>
      </div>
      {mode === 'photo' && (
        <div>
          <input type="file" accept="image/*" onChange={(e) => onFile(e.target.files?.[0] ?? null)} className="block w-full text-sm" />
          {shown && <img src={shown} alt="Эскиз" className="mt-2 max-h-48 rounded-md border border-ink/15" />}
        </div>
      )}
      {mode === 'blank' && <p className="text-sm text-ink-soft">В печатной форме останется пустое поле для рисунка от руки.</p>}
    </div>
  )
}
