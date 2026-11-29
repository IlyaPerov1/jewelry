import { useEffect, useState } from 'react'

interface Props {
  mode: 'photo' | 'blank'
  file: File | null
  onMode: (m: 'photo' | 'blank') => void
  onFile: (f: File | null) => void
}

export default function SketchBlock({ mode, file, onMode, onFile }: Props) {
  const [preview, setPreview] = useState('')
  useEffect(() => {
    if (!file) return setPreview('')
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => onMode('photo')} className={mode === 'photo' ? 'btn-primary' : 'btn-ghost'}>
          Прикрепить фото
        </button>
        <button type="button" onClick={() => { onMode('blank'); onFile(null) }} className={mode === 'blank' ? 'btn-primary' : 'btn-ghost'}>
          Оставить место под рисунок
        </button>
      </div>
      {mode === 'photo' && (
        <div>
          <input type="file" accept="image/*" onChange={(e) => onFile(e.target.files?.[0] ?? null)} className="block text-sm" />
          {preview && <img src={preview} alt="Эскиз" className="mt-3 max-h-56 rounded-md border border-ink/15" />}
        </div>
      )}
      {mode === 'blank' && <p className="text-sm text-ink-soft">В печатной форме останется пустое поле для рисунка от руки.</p>}
    </div>
  )
}
