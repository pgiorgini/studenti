import { useEffect, useState } from 'react'
import { listDocumenti, uploadDocumenti, trashFile } from './drive'
import DropZone from './DropZone'

export const catLabelOf = (v) => CATEGORIE.find((c) => c.value === v)?.label || v
export const CATEGORIE = [
  { value: 'tesi', label: 'Tesi' },
  { value: 'paper', label: 'Paper' },
  { value: 'relazione', label: 'Relazione / report' },
  { value: 'altro', label: 'Altro' },
]
const catLabel = (v) => CATEGORIE.find((c) => c.value === v)?.label || v
const oggi = () => new Date().toISOString().slice(0, 10)
const fmt = (d) => new Date(d + 'T12:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' })
const indovina = (files) => (files.some((f) => /tesi|thesis/i.test(f.name)) ? 'tesi' : files.some((f) => /paper|article/i.test(f.name)) ? 'paper' : 'altro')

// Sezione "Documenti" della pagina studente: file caricati senza passare da un meeting.
export default function Documenti({ student, onDocs }) {
  const [docs, setDocs] = useState([])
  useEffect(() => { onDocs?.(docs) }, [docs]) // eslint-disable-line react-hooks/exhaustive-deps
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [bozza, setBozza] = useState(null) // { files, categoria, data, nota }
  const [filtro, setFiltro] = useState('tutti')

  useEffect(() => {
    listDocumenti(student).then(setDocs).catch((e) => setError(e.message)).finally(() => setLoading(false))
  }, [student.id])

  const run = async (fn) => {
    setError('')
    setBusy(true)
    try { await fn() } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  const scegli = (files) => setBozza((b) => (b ? { ...b, files } : { files, categoria: indovina(files), data: oggi(), nota: '' }))

  const salva = (e) => {
    e.preventDefault()
    run(async () => {
      await uploadDocumenti(student, { ...bozza, nota: bozza.nota.trim() })
      setBozza(null)
      setDocs(await listDocumenti(student))
    })
  }

  const elimina = (d) => {
    if (!confirm(`Spostare "${d.name}" nel cestino di Drive?`)) return
    run(async () => { await trashFile(d.id); setDocs((xs) => xs.filter((x) => x.id !== d.id)) })
  }

  const visibili = docs.filter((d) => filtro === 'tutti' || d.categoria === filtro)

  return (
    <section className="card">
      <div className="section-head">
        <h2>Documenti <span className="count">{docs.length}</span></h2>
        <div className="chips">
          {[{ value: 'tutti', label: 'Tutti' }, ...CATEGORIE].map((c) => (
            <button key={c.value} className={filtro === c.value ? 'chip active' : 'chip'} onClick={() => setFiltro(c.value)}>{c.label}</button>
          ))}
        </div>
      </div>

      {!bozza ? (
        <DropZone files={[]} onChange={scegli} text="Trascina qui una nuova versione della tesi, un paper o qualsiasi file" />
      ) : (
        <form className="doc-form" onSubmit={salva}>
          <DropZone label="File da caricare" files={bozza.files} onChange={(files) => (files.length ? scegli(files) : setBozza(null))} />
          <div className="grid">
            <label>Tipo
              <select value={bozza.categoria} onChange={(e) => setBozza({ ...bozza, categoria: e.target.value })}>
                {CATEGORIE.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </label>
            <label>Data<input type="date" required value={bozza.data} onChange={(e) => setBozza({ ...bozza, data: e.target.value })} /></label>
            <label className="wide">Nota (facoltativa)
              <textarea rows={2} value={bozza.nota} onChange={(e) => setBozza({ ...bozza, nota: e.target.value })} placeholder="es. Versione 3, con il capitolo 4 rivisto" autoFocus />
            </label>
          </div>
          <div className="actions">
            <button type="button" className="secondary" onClick={() => setBozza(null)} disabled={busy}>Annulla</button>
            <button type="submit" disabled={busy}>{busy ? 'Caricamento su Drive…' : 'Carica'}</button>
          </div>
        </form>
      )}

      {error && <p className="error">{error}</p>}
      {loading ? <p className="muted">Caricamento…</p> : visibili.length === 0 ? (
        <p className="muted">{docs.length ? 'Nessun documento di questo tipo.' : 'Nessun documento caricato.'}</p>
      ) : (
        <ul className="docs">
          {visibili.map((d) => (
            <li key={d.id}>
              <span className="muted doc-date">{fmt(d.data)}</span>
              <span className={`tag ${d.categoria}`}>{catLabel(d.categoria)}</span>
              <div className="doc-main">
                <a href={d.webViewLink} target="_blank" rel="noreferrer">{d.name}</a>
                {d.description && <div className="muted pre">{d.description}</div>}
              </div>
              <button className="link danger" onClick={() => elimina(d)} disabled={busy} title="Sposta nel cestino">✕</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
