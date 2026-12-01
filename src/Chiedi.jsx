import { useEffect, useRef, useState } from 'react'
import {
  getApiKey, setApiKey, caricaArchivio, chiedi, costoStimato, messaggioErrore, LIMITE_TOKEN,
} from './archivio'

const ESEMPI = [
  'Quali studenti non vedo da più di un mese?',
  'Quali decisioni sono ancora aperte, studente per studente?',
  'Riassumi a che punto è ciascun tesista magistrale.',
  'Chi sta lavorando su temi simili e potrebbe collaborare?',
]

const euro = (usd) => (usd < 0.01 ? 'meno di 1 centesimo' : `circa ${usd.toFixed(2).replace('.', ',')} $`)
const numero = (n) => n.toLocaleString('it-IT')

// Rende le risposte: paragrafi, elenchi "- " e **grassetto**
function Testo({ testo }) {
  const inline = (s, key) => s.split(/(\*\*[^*]+\*\*)/g).map((p, i) =>
    p.startsWith('**') && p.endsWith('**') ? <strong key={`${key}-${i}`}>{p.slice(2, -2)}</strong> : p)
  const blocchi = []
  let lista = null
  testo.split('\n').forEach((riga, i) => {
    const m = riga.match(/^\s*[-*•]\s+(.*)$/)
    if (m) {
      if (!lista) { lista = []; blocchi.push(<ul key={`u${i}`}>{lista}</ul>) }
      lista.push(<li key={i}>{inline(m[1], i)}</li>)
    } else {
      lista = null
      if (riga.trim()) blocchi.push(<p key={i}>{inline(riga.replace(/^#+\s*/, ''), i)}</p>)
    }
  })
  return <div className="risposta">{blocchi}</div>
}

export default function Chiedi({ students, studenteIniziale, onBack }) {
  const [chiave, setChiave] = useState(getApiKey())
  const [chiaveInput, setChiaveInput] = useState('')
  const [mostraImpostazioni, setMostraImpostazioni] = useState(!getApiKey())
  const [ambito, setAmbito] = useState(studenteIniziale || 'tutti')
  const [includiArchiviati, setIncludiArchiviati] = useState(false)
  const [includiPdf, setIncludiPdf] = useState(true)
  const [archivio, setArchivio] = useState(null)
  const [storia, setStoria] = useState([]) // [{ domanda, risposta, costo }]
  const [domanda, setDomanda] = useState('')
  const [inCorso, setInCorso] = useState(null) // { domanda, risposta }
  const [stato, setStato] = useState('')
  const [error, setError] = useState('')
  const fine = useRef(null)

  // Cambiando ambito o opzioni l'archivio va ricaricato e la conversazione ricomincia
  useEffect(() => { setArchivio(null); setStoria([]) }, [ambito, includiArchiviati, includiPdf])
  useEffect(() => { fine.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [storia, inCorso?.risposta])

  const selezionati = () => (ambito === 'tutti'
    ? students.filter((s) => includiArchiviati || s.stato !== 'archiviato')
    : students.filter((s) => s.id === ambito))

  const salvaChiave = (e) => {
    e.preventDefault()
    setApiKey(chiaveInput)
    setChiave(getApiKey())
    setChiaveInput('')
    setMostraImpostazioni(false)
  }

  const invia = async (testo) => {
    const q = (testo ?? domanda).trim()
    if (!q || inCorso) return
    setError('')
    setDomanda('')
    setInCorso({ domanda: q, risposta: '' })
    try {
      let a = archivio
      if (!a) {
        a = await caricaArchivio(selezionati(), { includiPdf }, setStato)
        setStato('')
        if (a.token > LIMITE_TOKEN) {
          throw new Error(`L'archivio è troppo grande per una sola domanda (${numero(a.token)} token, il massimo è circa ${numero(LIMITE_TOKEN)}). Scegli un singolo studente o togli i PDF.`)
        }
        setArchivio(a)
      }
      setStato('Claude sta leggendo l\'archivio…')
      const r = await chiedi({
        archivio: a,
        storia,
        domanda: q,
        onText: (t) => { setStato(''); setInCorso({ domanda: q, risposta: t }) },
      })
      setStoria((xs) => [...xs, { domanda: q, risposta: r.testo, costo: r.costo, troncata: r.troncata }])
    } catch (e) {
      setError(messaggioErrore(e))
      setDomanda(q)
    } finally {
      setInCorso(null)
      setStato('')
    }
  }

  const nomeAmbito = ambito === 'tutti' ? 'tutto l\'archivio' : (() => { const s = students.find((x) => x.id === ambito); return s ? `${s.cognome} ${s.nome}` : '' })()
  const stima = archivio && costoStimato(archivio.token)

  return (
    <div className="app chiedi">
      <header>
        <button className="link" onClick={onBack}>← Tutti gli studenti</button>
        <button className="secondary" onClick={() => setMostraImpostazioni((x) => !x)}>Chiave API</button>
      </header>
      <h1>Chiedi all'archivio</h1>
      <p className="muted">Fai una domanda su meeting, decisioni e documenti dei tuoi studenti. Claude risponde leggendo il materiale su Drive e indica da dove prende ogni informazione.</p>

      {mostraImpostazioni && (
        <section className="card">
          <h2>Chiave API Claude</h2>
          {chiave
            ? <p>Chiave salvata in questo browser (termina con <code>…{chiave.slice(-4)}</code>). <button className="link danger" onClick={() => { setApiKey(''); setChiave('') }}>Rimuovi</button></p>
            : <p className="muted">Per usare questa funzione serve una chiave API di Anthropic. Si crea su <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noreferrer">console.anthropic.com</a> (Settings → API keys), dopo aver aggiunto un credito in Billing.</p>}
          <form className="inline-form" onSubmit={salvaChiave}>
            <input type="password" value={chiaveInput} onChange={(e) => setChiaveInput(e.target.value)} placeholder="sk-ant-…" autoComplete="off" />
            <button type="submit" disabled={!chiaveInput.trim()}>{chiave ? 'Sostituisci' : 'Salva'}</button>
          </form>
          <p className="muted small">La chiave resta solo in questo browser: su un altro computer andrà inserita di nuovo. I testi dell'archivio vengono inviati ad Anthropic solo quando fai una domanda, e via API non sono usati per addestrare i modelli.</p>
        </section>
      )}

      <section className="card">
        <div className="chiedi-opzioni">
          <label>Su chi?
            <select value={ambito} onChange={(e) => setAmbito(e.target.value)} disabled={!!inCorso}>
              <option value="tutti">Tutti gli studenti</option>
              {students.map((s) => <option key={s.id} value={s.id}>{s.cognome} {s.nome}{s.stato === 'archiviato' ? ' (archiviato)' : ''}</option>)}
            </select>
          </label>
          {ambito === 'tutti' && <label className="check"><input type="checkbox" checked={includiArchiviati} onChange={(e) => setIncludiArchiviati(e.target.checked)} disabled={!!inCorso} /> Includi archiviati</label>}
          <label className="check"><input type="checkbox" checked={includiPdf} onChange={(e) => setIncludiPdf(e.target.checked)} disabled={!!inCorso} /> Leggi anche i PDF (tesi, paper)</label>
        </div>
        {archivio && (
          <p className="muted small">
            Archivio caricato: {archivio.studenti} student{archivio.studenti === 1 ? 'e' : 'i'}, {archivio.meeting} meeting, {archivio.documenti} documenti{archivio.pdf ? ` (${archivio.pdf} PDF letti)` : ''}, {numero(archivio.token)} token.
            {' '}Costo: {euro(stima.prima)} per la prima domanda, {euro(stima.successive)} di lettura per le successive entro 5 minuti (più la risposta).
            {archivio.pdfNonLetti.length > 0 && ` PDF non letti perché troppo grandi in totale: ${archivio.pdfNonLetti.join(', ')}.`}
          </p>
        )}
      </section>

      <section className="card conversazione">
        {storia.length === 0 && !inCorso && (
          <div className="esempi">
            <p className="muted">Qualche esempio:</p>
            {(ambito === 'tutti' ? ESEMPI : ['A che punto è con la tesi?', 'Cosa abbiamo deciso negli ultimi meeting?', 'Quali problemi sono emersi più volte?'])
              .map((e) => <button key={e} className="chip" onClick={() => invia(e)} disabled={!chiave}>{e}</button>)}
          </div>
        )}
        {[...storia, ...(inCorso ? [inCorso] : [])].map((t, i) => (
          <div key={i} className="turno">
            <div className="domanda">{t.domanda}</div>
            {t.risposta ? <Testo testo={t.risposta} /> : null}
            {t.troncata && <p className="muted small">La risposta è stata interrotta perché troppo lunga.</p>}
            {t.costo !== undefined && <p className="muted small costo">Costo: {euro(t.costo)}</p>}
          </div>
        ))}
        {stato && <p className="muted">{stato}</p>}
        {error && <p className="error">{error}</p>}
        <div ref={fine} />
        <form className="inline-form chiedi-form" onSubmit={(e) => { e.preventDefault(); invia() }}>
          <textarea
            rows={2}
            value={domanda}
            onChange={(e) => setDomanda(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); invia() } }}
            placeholder={chiave ? `Domanda su ${nomeAmbito}…` : 'Prima inserisci la chiave API (pulsante in alto a destra)'}
            disabled={!chiave || !!inCorso}
          />
          <button type="submit" disabled={!chiave || !!inCorso || !domanda.trim()}>Chiedi</button>
        </form>
        {storia.length > 0 && !inCorso && <button className="link small" onClick={() => setStoria([])}>Nuova conversazione</button>}
      </section>
    </div>
  )
}
