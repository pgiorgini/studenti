import { tipoLabel } from './config'
import { catLabelOf } from './Documenti'

const GIORNO = 86400000
const oggi = () => new Date(new Date().toISOString().slice(0, 10) + 'T12:00:00')
const data = (d) => new Date(d + 'T12:00:00')
const fmt = (d) => data(d).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })
const giorniDa = (d) => Math.round((oggi() - data(d)) / GIORNO)

function quando(d) {
  const g = giorniDa(d)
  if (g === 0) return 'oggi'
  if (g === 1) return 'ieri'
  if (g > 0) return g < 60 ? `${g} giorni fa` : `${Math.round(g / 30)} mesi fa`
  return g === -1 ? 'domani' : `tra ${-g} giorni`
}

function durata(d) {
  const g = giorniDa(d)
  if (g < 0) return null
  if (g < 31) return `${g} giorn${g === 1 ? 'o' : 'i'}`
  const m = Math.round(g / 30.4)
  return m < 12 ? `${m} mes${m === 1 ? 'e' : 'i'}` : `${(g / 365).toFixed(1).replace('.', ',')} anni`
}

const elenco = (xs) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join('; ')} e ${xs[xs.length - 1]}`)

// Costruisce la sintesi testuale a partire dai dati già presenti (nessun servizio esterno).
export function buildSintesi(s, meetings, decisioni, docs) {
  const righe = []

  // Chi è e da quanto
  let intro = `${s.nome} ${s.cognome} (${tipoLabel(s.tipo)}${s.stato !== 'attivo' ? `, ${s.stato}` : ''})`
  intro += s.argomento ? ` lavora su «${s.argomento}»` : ' non ha ancora un argomento registrato'
  if (s.dataInizio && durata(s.dataInizio)) intro += `, da ${durata(s.dataInizio)} (dal ${fmt(s.dataInizio)})`
  intro += '.'
  if (s.dataFinePrevista) {
    const g = -giorniDa(s.dataFinePrevista)
    intro += g >= 0 ? ` La conclusione è prevista ${quando(s.dataFinePrevista)}, il ${fmt(s.dataFinePrevista)}.` : ` La data di fine prevista (${fmt(s.dataFinePrevista)}) è passata da ${-g} giorni.`
  }
  righe.push({ titolo: 'Profilo', testo: intro })

  // Meeting
  if (!meetings.length) {
    righe.push({ titolo: 'Meeting', testo: 'Nessun meeting registrato finora.', avviso: true })
  } else {
    const [ultimo] = meetings
    const recenti = meetings.filter((m) => giorniDa(m.data) <= 30 && giorniDa(m.data) >= 0).length
    let t = `Ultimo meeting il ${fmt(ultimo.data)} (${quando(ultimo.data)})${ultimo.titolo ? `: «${ultimo.titolo}»` : ''}. `
    t += `In totale ${meetings.length} meeting${recenti ? `, di cui ${recenti} negli ultimi 30 giorni` : ''}.`
    const precedenti = meetings.slice(1, 3).filter((m) => m.titolo).map((m) => `«${m.titolo}» (${fmt(m.data)})`)
    if (precedenti.length) t += ` Prima: ${elenco(precedenti)}.`
    righe.push({ titolo: 'Meeting', testo: t, avviso: s.stato === 'attivo' && giorniDa(ultimo.data) > 30 })
  }

  // Decisioni
  const aperte = decisioni.filter((d) => !d.fatta)
  const fatte = decisioni.filter((d) => d.fatta)
  if (!decisioni.length) {
    righe.push({ titolo: 'Decisioni', testo: 'Nessuna decisione registrata.' })
  } else {
    let t = aperte.length
      ? `${aperte.length} decision${aperte.length === 1 ? 'e' : 'i'} ancora da completare: ${elenco(aperte.slice(0, 3).map((d) => `«${d.testo}» (${fmt(d.data)})`))}${aperte.length > 3 ? ` e altre ${aperte.length - 3}` : ''}.`
      : 'Tutte le decisioni prese sono state completate.'
    if (fatte.length) t += ` ${fatte.length} già completat${fatte.length === 1 ? 'a' : 'e'}.`
    righe.push({ titolo: 'Decisioni', testo: t })
  }

  // Documenti
  if (!docs.length) {
    righe.push({ titolo: 'Documenti', testo: 'Nessun documento caricato.' })
  } else {
    const ultimi = docs.slice(0, 3).map((d) => `${d.name} (${catLabelOf(d.categoria).toLowerCase()}, ${fmt(d.data)}${d.description ? ` – ${d.description.split('\n')[0]}` : ''})`)
    const tesi = docs.filter((d) => d.categoria === 'tesi')
    let t = `${docs.length} document${docs.length === 1 ? 'o' : 'i'} caricat${docs.length === 1 ? 'o' : 'i'}. Più recent${ultimi.length === 1 ? 'e' : 'i'}: ${elenco(ultimi)}.`
    if (tesi.length && !docs.slice(0, 3).includes(tesi[0])) t += ` Ultima versione della tesi: ${tesi[0].name}, ${quando(tesi[0].data)}.`
    righe.push({ titolo: 'Documenti', testo: t })
  }
  return righe
}

export default function Sintesi({ student, meetings, decisioni, docs }) {
  const righe = buildSintesi(student, meetings, decisioni, docs)
  return (
    <section className="card sintesi">
      <h2>Sintesi</h2>
      {righe.map((r) => (
        <p key={r.titolo} className={r.avviso ? 'avviso' : ''}><strong>{r.titolo}.</strong> {r.testo}</p>
      ))}
    </section>
  )
}
