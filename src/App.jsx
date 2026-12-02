import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { signIn, signOut } from './auth'
import { listStudents, createStudent, updateStudent, folderUrl, getRootFolderId } from './drive'
import { TIPI, tipoLabel, statoLabel, CLIENT_ID } from './config'
import StudentForm from './StudentForm'
import StudentPage from './StudentPage'
// caricata solo quando serve: contiene la libreria di Claude
const Chiedi = lazy(() => import('./Chiedi'))

const idFromHash = () => (location.hash.match(/^#\/studente\/(.+)$/) || [])[1] || null
// #/chiedi oppure #/chiedi/<id studente>
const chiediFromHash = () => { const m = location.hash.match(/^#\/chiedi(?:\/(.+))?$/); return m ? (m[1] || 'tutti') : null }

export default function App() {
  const [logged, setLogged] = useState(false)
  const [students, setStudents] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [filtroTipo, setFiltroTipo] = useState('tutti')
  const [mostraArchiviati, setMostraArchiviati] = useState(false)
  const [cerca, setCerca] = useState('')
  const [editing, setEditing] = useState(null) // null | 'new' | student
  const [saving, setSaving] = useState(false)
  const [rootId, setRootId] = useState(null)
  const [openId, setOpenId] = useState(idFromHash())
  const [chiediSu, setChiediSu] = useState(chiediFromHash())

  useEffect(() => {
    const onHash = () => { setOpenId(idFromHash()); setChiediSu(chiediFromHash()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  const apri = (s) => { location.hash = `/studente/${s.id}` }
  const chiudi = () => { location.hash = '' }
  const aperto = openId ? students.find((s) => s.id === openId) : null

  const run = async (fn) => {
    setError('')
    try { return await fn() } catch (e) { setError(e.message); throw e }
  }

  const load = () => run(async () => {
    setLoading(true)
    try {
      setRootId(await getRootFolderId())
      setStudents(await listStudents())
    } finally { setLoading(false) }
  })

  const login = async () => {
    await run(() => signIn())
    setLogged(true)
    load().catch(() => {})
  }

  useEffect(() => {
    if (sessionStorage.getItem('hadSession')) {
      signIn({ silent: true }).then(() => { setLogged(true); load().catch(() => {}) }).catch(() => {})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const save = async (data) => {
    setSaving(true)
    try {
      await run(async () => {
        if (editing === 'new') {
          const created = await createStudent(data)
          setStudents((xs) => [...xs, created])
        } else {
          const updated = await updateStudent({ ...editing, ...data })
          setStudents((xs) => xs.map((x) => (x.fileId === updated.fileId ? updated : x)))
        }
        setEditing(null)
      })
    } catch { /* errore già mostrato */ } finally { setSaving(false) }
  }

  const archivia = (s) => run(async () => {
    const updated = await updateStudent({ ...s, stato: s.stato === 'archiviato' ? 'attivo' : 'archiviato' })
    setStudents((xs) => xs.map((x) => (x.fileId === updated.fileId ? updated : x)))
  }).catch(() => {})

  const visibili = useMemo(() => {
    const t = cerca.trim().toLowerCase()
    return students
      .filter((s) => mostraArchiviati || s.stato !== 'archiviato')
      .filter((s) => filtroTipo === 'tutti' || s.tipo === filtroTipo)
      .filter((s) => !t || [s.nome, s.cognome, s.email, s.argomento, s.matricola].join(' ').toLowerCase().includes(t))
  }, [students, filtroTipo, mostraArchiviati, cerca])

  const conteggi = useMemo(() => {
    const c = { tutti: 0 }
    students.filter((s) => s.stato !== 'archiviato').forEach((s) => { c.tutti++; c[s.tipo] = (c[s.tipo] || 0) + 1 })
    return c
  }, [students])

  if (!logged) {
    return (
      <div className="login">
        <h1>Studenti</h1>
        <p>Anagrafica di tesisti, stagisti e dottorandi, salvata sul tuo Google Drive.</p>
        {!CLIENT_ID && <p className="error">Configurazione mancante: imposta VITE_GOOGLE_CLIENT_ID (vedi README).</p>}
        <button onClick={() => login().catch(() => {})} disabled={!CLIENT_ID}>Accedi con Google</button>
        {error && <p className="error">{error}</p>}
      </div>
    )
  }

  const modal = editing && (
    <StudentForm initial={editing === 'new' ? null : editing} saving={saving} onSave={save} onCancel={() => !saving && setEditing(null)} />
  )

  if (chiediSu) {
    if (loading) return <div className="app"><p>Caricamento da Drive…</p></div>
    return (
      <Suspense fallback={<div className="app"><p>Caricamento…</p></div>}>
        <Chiedi key={chiediSu} students={students} studenteIniziale={chiediSu} onBack={chiudi} />
      </Suspense>
    )
  }

  if (aperto) {
    return (
      <>
        <StudentPage key={aperto.id} student={aperto} onBack={chiudi} onEdit={() => setEditing(aperto)} />
        {modal}
      </>
    )
  }

  return (
    <div className="app">
      <header>
        <h1>Studenti</h1>
        <div className="header-actions">
          <button onClick={() => { location.hash = '/chiedi' }}>Chiedi all'archivio</button>
          {rootId && <a href={folderUrl(rootId)} target="_blank" rel="noreferrer">Apri cartella su Drive</a>}
          <button className="secondary" onClick={() => { signOut(); setLogged(false); setStudents([]) }}>Esci</button>
        </div>
      </header>

      <div className="toolbar">
        <div className="chips">
          {[{ value: 'tutti', label: 'Tutti' }, ...TIPI].map((t) => (
            <button key={t.value} className={filtroTipo === t.value ? 'chip active' : 'chip'} onClick={() => setFiltroTipo(t.value)}>
              {t.label} <span className="count">{conteggi[t.value] || 0}</span>
            </button>
          ))}
        </div>
        <input className="search" placeholder="Cerca…" value={cerca} onChange={(e) => setCerca(e.target.value)} />
        <label className="check"><input type="checkbox" checked={mostraArchiviati} onChange={(e) => setMostraArchiviati(e.target.checked)} /> Mostra archiviati</label>
        <button onClick={() => setEditing('new')}>+ Nuovo studente</button>
      </div>

      {error && <p className="error">{error}</p>}
      {loading ? <p>Caricamento da Drive…</p> : visibili.length === 0 ? (
        <p className="empty">{students.length ? 'Nessuno studente corrisponde ai filtri.' : 'Nessuno studente ancora. Aggiungine uno con "+ Nuovo studente".'}</p>
      ) : (
        <table>
          <thead>
            <tr><th>Studente</th><th>Tipo</th><th>Argomento</th><th>Inizio</th><th>Stato</th><th></th></tr>
          </thead>
          <tbody>
            {visibili.map((s) => (
              <tr key={s.fileId} className={s.stato === 'archiviato' ? 'archived' : ''}>
                <td><button className="student-link" onClick={() => apri(s)}>{s.cognome} {s.nome}</button>{s.email && <div className="muted">{s.email}</div>}</td>
                <td><span className={`badge ${s.tipo}`}>{tipoLabel(s.tipo)}</span></td>
                <td>{s.argomento}</td>
                <td>{s.dataInizio}</td>
                <td>{statoLabel(s.stato)}</td>
                <td className="row-actions">
                  <button className="link" onClick={() => apri(s)}>Apri</button>
                  <button className="link" onClick={() => setEditing(s)}>Modifica</button>
                  <button className="link" onClick={() => archivia(s)}>{s.stato === 'archiviato' ? 'Ripristina' : 'Archivia'}</button>
                  {s.folderId && <a href={folderUrl(s.folderId)} target="_blank" rel="noreferrer">Cartella</a>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {modal}
    </div>
  )
}
