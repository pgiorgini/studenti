import { useRef, useState } from 'react'

// Riquadro dove trascinare i file (o cliccare per sceglierli).
// files: elenco attuale di File; onChange(nuovoElenco)
export default function DropZone({ label, hint, text, files, onChange }) {
  const [over, setOver] = useState(false)
  const input = useRef(null)
  const aggiungi = (list) => {
    const nuovi = [...list].filter((f) => !files.some((x) => x.name === f.name && x.size === f.size))
    if (nuovi.length) onChange([...files, ...nuovi])
  }

  return (
    <div className="wide dz-wrap">
      {label && <span className="dz-label">{label}</span>}
      <div
        className={`dropzone${over ? ' over' : ''}`}
        onClick={() => input.current.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); aggiungi(e.dataTransfer.files) }}
      >
        <input ref={input} type="file" multiple hidden onChange={(e) => { aggiungi(e.target.files); e.target.value = '' }} />
        <div>{text || 'Trascina qui i file'} oppure <span className="dz-click">clicca per sceglierli</span></div>
        {hint && <div className="muted">{hint}</div>}
      </div>
      {files.length > 0 && (
        <ul className="dz-files">
          {files.map((f, i) => (
            <li key={f.name + f.size}>
              {f.name} <span className="muted">({Math.max(1, Math.round(f.size / 1024))} KB)</span>
              <button type="button" className="link danger" onClick={() => onChange(files.filter((_, j) => j !== i))} title="Rimuovi">✕</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
