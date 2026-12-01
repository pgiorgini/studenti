import { useState } from 'react'
import DropZone from './DropZone'

// File trascinati sulla pagina: quelli di testo vanno tra le trascrizioni, il resto tra gli altri file
const sembraTrascrizione = (f) => /trascri|transcri/i.test(f.name) || /\.(txt|vtt|srt|docx?|md)$/i.test(f.name)

const oggi = () => new Date().toISOString().slice(0, 10)

// Form per un nuovo meeting: data, titolo, note scritte, trascrizione (file o testo incollato),
// altri file e decisioni prese (una per riga).
export default function MeetingForm({ onSave, onCancel, saving, initialFiles = [] }) {
  const [data, setData] = useState(oggi())
  const [titolo, setTitolo] = useState('')
  const [note, setNote] = useState('')
  const [trascrizioneTesto, setTrascrizioneTesto] = useState('')
  const [trascrizioni, setTrascrizioni] = useState(initialFiles.filter(sembraTrascrizione))
  const [altri, setAltri] = useState(initialFiles.filter((f) => !sembraTrascrizione(f)))
  const [decisioni, setDecisioni] = useState('')

  const submit = (e) => {
    e.preventDefault()
    const testi = []
    if (note.trim()) testi.push({ name: `Note ${data}.md`, text: note, tipo: 'note' })
    if (trascrizioneTesto.trim()) testi.push({ name: `Trascrizione ${data}.txt`, text: trascrizioneTesto, tipo: 'trascrizione' })
    onSave({
      data,
      titolo: titolo.trim(),
      testi,
      files: [
        ...trascrizioni.map((file) => ({ file, tipo: 'trascrizione' })),
        ...altri.map((file) => ({ file, tipo: 'altro' })),
      ],
      decisioni: decisioni.split('\n').map((x) => x.replace(/^\s*[-*•]\s*/, '').trim()).filter(Boolean),
    })
  }

  return (
    <div className="overlay" onClick={onCancel}>
      <form className="modal" onSubmit={submit} onClick={(e) => e.stopPropagation()}>
        <h2>Nuovo meeting</h2>
        <div className="grid">
          <label>Data *<input type="date" required value={data} onChange={(e) => setData(e.target.value)} /></label>
          <label>Titolo / argomento<input value={titolo} onChange={(e) => setTitolo(e.target.value)} placeholder="es. Revisione capitolo 2" autoFocus /></label>
          <label className="wide">Note del meeting<textarea rows={5} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Cosa vi siete detti, prossimi passi…" /></label>
          <DropZone label="Trascrizione" hint=".txt, .docx, .pdf, .vtt…" files={trascrizioni} onChange={setTrascrizioni} />
          <label className="wide">…oppure incolla il testo della trascrizione
            <textarea rows={3} value={trascrizioneTesto} onChange={(e) => setTrascrizioneTesto(e.target.value)} />
          </label>
          <DropZone label="Altri file" hint="slide, bozze, appunti scansionati…" files={altri} onChange={setAltri} />
          <label className="wide">Decisioni prese (una per riga)
            <textarea rows={3} value={decisioni} onChange={(e) => setDecisioni(e.target.value)} placeholder={'Consegnare bozza capitolo 2 entro il 15\nUsare il dataset X'} />
          </label>
        </div>
        <div className="actions">
          <button type="button" className="secondary" onClick={onCancel} disabled={saving}>Annulla</button>
          <button type="submit" disabled={saving}>{saving ? 'Caricamento su Drive…' : 'Salva meeting'}</button>
        </div>
      </form>
    </div>
  )
}
