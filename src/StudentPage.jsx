import { useEffect, useState } from 'react'
import {
  listMeetings, createMeeting, addMeetingFiles, trashFile, readText, isText,
  listDecisioni, saveDecisioni, folderUrl,
} from './drive'
import { tipoLabel, statoLabel } from './config'
import MeetingForm from './MeetingForm'
import DropZone from './DropZone'
import Documenti from './Documenti'
import Sintesi from './Sintesi'

const TIPO_FILE = { trascrizione: 'Trascrizione', note: 'Note', altro: 'File' }
const oggi = () => new Date().toISOString().slice(0, 10)
const fmt = (d) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' }) : '')

export default function StudentPage({ student: s, onBack, onEdit }) {
  const [meetings, setMeetings] = useState([])
  const [decisioni, setDecisioni] = useState([])
  const [docs, setDocs] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [nuovoMeeting, setNuovoMeeting] = useState(null) // null | { files: [...] }
  const [nuovaDecisione, setNuovaDecisione] = useState('')
  const [aperto, setAperto] = useState({}) // fileId -> testo mostrato
  const [dropSu, setDropSu] = useState(null) // meeting su cui si sta trascinando

  const run = async (fn) => {
    setError('')
    setBusy(true)
    try { return await fn() } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  const load = async () => {
    const [m, d] = await Promise.all([listMeetings(s), listDecisioni(s)])
    setMeetings(m)
    setDecisioni(d)
  }

  useEffect(() => {
    setLoading(true)
    load().catch((e) => setError(e.message)).finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.id])

  const salvaDecisioni = async (lista) => {
    await saveDecisioni(s, lista)
    setDecisioni([...lista].sort((a, b) => (b.data || '').localeCompare(a.data || '')))
  }

  const salvaMeeting = (m) => run(async () => {
    const meetingId = await createMeeting(s, m)
    if (m.decisioni.length) {
      await salvaDecisioni([
        ...decisioni,
        ...m.decisioni.map((testo) => ({ id: crypto.randomUUID(), data: m.data, testo, meetingId, meetingTitolo: m.titolo || fmt(m.data), fatta: false })),
      ])
    }
    setNuovoMeeting(null)
    setMeetings(await listMeetings(s))
  })

  const aggiungiFile = (meetingId, fileList) => run(async () => {
    await addMeetingFiles(s, meetingId, { files: [...fileList].map((file) => ({ file, tipo: 'altro' })) })
    setMeetings(await listMeetings(s))
  })

  const eliminaMeeting = (m) => {
    if (!confirm(`Spostare nel cestino di Drive il meeting del ${fmt(m.data)} e i suoi file?`)) return
    run(async () => { await trashFile(m.id); setMeetings((xs) => xs.filter((x) => x.id !== m.id)) })
  }

  const mostra = (f) => {
    if (aperto[f.id] !== undefined) return setAperto(({ [f.id]: _, ...rest }) => rest)
    run(async () => { const t = await readText(f.id); setAperto((a) => ({ ...a, [f.id]: t })) })
  }

  const aggiungiDecisione = (e) => {
    e.preventDefault()
    const testo = nuovaDecisione.trim()
    if (!testo) return
    run(async () => {
      await salvaDecisioni([...decisioni, { id: crypto.randomUUID(), data: oggi(), testo, fatta: false }])
      setNuovaDecisione('')
    })
  }

  const toggleFatta = (d) => run(() => salvaDecisioni(decisioni.map((x) => (x.id === d.id ? { ...x, fatta: !x.fatta } : x))))
  const eliminaDecisione = (d) => {
    if (!confirm('Eliminare questa decisione?')) return
    run(() => salvaDecisioni(decisioni.filter((x) => x.id !== d.id)))
  }

  return (
    <div className="app">
      <header>
        <button className="link" onClick={onBack}>← Tutti gli studenti</button>
        <div className="header-actions">
          <a href={`#/chiedi/${s.id}`}>Chiedi su {s.nome}</a>
          {s.folderId && <a href={folderUrl(s.folderId)} target="_blank" rel="noreferrer">Cartella su Drive</a>}
          <button className="secondary" onClick={onEdit}>Modifica dati</button>
        </div>
      </header>

      <section className="card profile">
        <h1>{s.cognome} {s.nome} <span className={`badge ${s.tipo}`}>{tipoLabel(s.tipo)}</span></h1>
        {s.argomento && <p className="topic">{s.argomento}</p>}
        <dl>
          {s.email && <><dt>Email</dt><dd><a href={`mailto:${s.email}`}>{s.email}</a></dd></>}
          {s.matricola && <><dt>Matricola</dt><dd>{s.matricola}</dd></>}
          {s.corsoDiStudio && <><dt>Corso</dt><dd>{s.corsoDiStudio}</dd></>}
          {s.correlatori && <><dt>Correlatori</dt><dd>{s.correlatori}</dd></>}
          {(s.dataInizio || s.dataFinePrevista) && <><dt>Periodo</dt><dd>{fmt(s.dataInizio) || '—'} → {fmt(s.dataFinePrevista) || '—'}</dd></>}
          <dt>Stato</dt><dd>{statoLabel(s.stato)}</dd>
        </dl>
        {s.note && <p className="muted pre">{s.note}</p>}
      </section>

      {error && <p className="error">{error}</p>}
      {!loading && docs && <Sintesi student={s} meetings={meetings} decisioni={decisioni} docs={docs} />}

      <Documenti student={s} onDocs={setDocs} />

      {loading ? <p>Caricamento da Drive…</p> : (
        <div className="columns">
          <section className="card">
            <div className="section-head">
              <h2>Meeting <span className="count">{meetings.length}</span></h2>
              <button onClick={() => setNuovoMeeting({ files: [] })} disabled={busy}>+ Nuovo meeting</button>
            </div>
            {busy && <p className="muted">Salvataggio su Drive…</p>}
            {meetings.length > 0 && <p className="muted small">Puoi trascinare file direttamente su un meeting per aggiungerli.</p>}
            <DropZone
              files={[]}
              text="Trascina qui la trascrizione o le note di un meeting"
              onChange={(files) => setNuovoMeeting({ files })}
            />
            {meetings.length === 0 && <p className="muted">Nessun meeting registrato.</p>}
            {meetings.map((m) => (
              <article
                key={m.id}
                className={`meeting${dropSu === m.id ? ' over' : ''}`}
                onDragOver={(e) => { e.preventDefault(); setDropSu(m.id) }}
                onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDropSu(null) }}
                onDrop={(e) => { e.preventDefault(); setDropSu(null); if (e.dataTransfer.files.length && !busy) aggiungiFile(m.id, e.dataTransfer.files) }}
              >
                <div className="meeting-head">
                  <div><strong>{fmt(m.data)}</strong>{m.titolo && <> · {m.titolo}</>}</div>
                  <div className="row-actions">
                    <a href={folderUrl(m.id)} target="_blank" rel="noreferrer">Cartella</a>
                    <label className="link file-link">+ File<input type="file" multiple hidden onChange={(e) => { aggiungiFile(m.id, e.target.files); e.target.value = '' }} /></label>
                    <button className="link danger" onClick={() => eliminaMeeting(m)} disabled={busy}>Elimina</button>
                  </div>
                </div>
                {dropSu === m.id && <div className="drop-hint">Rilascia per aggiungere i file a questo meeting</div>}
                {m.files.length === 0 && <p className="muted">Nessun file. Trascinali qui.</p>}
                <ul className="files">
                  {m.files.map((f) => (
                    <li key={f.id}>
                      <span className={`tag ${f.appProperties?.tipo}`}>{TIPO_FILE[f.appProperties?.tipo] || 'File'}</span>
                      <a href={f.webViewLink} target="_blank" rel="noreferrer">{f.name}</a>
                      {isText(f) && <button className="link" onClick={() => mostra(f)}>{aperto[f.id] !== undefined ? 'Nascondi' : 'Leggi'}</button>}
                      {aperto[f.id] !== undefined && <pre className="preview">{aperto[f.id]}</pre>}
                    </li>
                  ))}
                </ul>
                {decisioni.some((d) => d.meetingId === m.id) && (
                  <div className="muted">Decisioni: {decisioni.filter((d) => d.meetingId === m.id).map((d) => d.testo).join(' · ')}</div>
                )}
              </article>
            ))}
          </section>

          <section className="card">
            <h2>Decisioni <span className="count">{decisioni.length}</span></h2>
            <form className="inline-form" onSubmit={aggiungiDecisione}>
              <input value={nuovaDecisione} onChange={(e) => setNuovaDecisione(e.target.value)} placeholder="Nuova decisione…" />
              <button type="submit" disabled={busy || !nuovaDecisione.trim()}>Aggiungi</button>
            </form>
            {decisioni.length === 0 && <p className="muted">Nessuna decisione registrata.</p>}
            <ul className="decisions">
              {decisioni.map((d) => (
                <li key={d.id} className={d.fatta ? 'done' : ''}>
                  <input type="checkbox" checked={!!d.fatta} onChange={() => toggleFatta(d)} disabled={busy} title="Segna come completata" />
                  <div>
                    <div>{d.testo}</div>
                    <div className="muted">{fmt(d.data)}{d.meetingTitolo && ` · meeting: ${d.meetingTitolo}`}</div>
                  </div>
                  <button className="link danger" onClick={() => eliminaDecisione(d)} disabled={busy} title="Elimina">✕</button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {nuovoMeeting && <MeetingForm initialFiles={nuovoMeeting.files} saving={busy} onSave={salvaMeeting} onCancel={() => !busy && setNuovoMeeting(null)} />}
    </div>
  )
}
