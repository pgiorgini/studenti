// "Chiedi all'archivio": raccoglie da Drive tutto il materiale degli studenti
// e lo invia a Claude insieme alla domanda.
//
// Non serve un indice separato (embedding): l'intero archivio testuale viene
// passato a Claude, che ha una finestra di contesto di 1 milione di token.
// Grazie al prompt caching, le domande successive (entro 5 minuti) rileggono
// l'archivio dalla cache e costano circa un ventesimo.
import Anthropic from '@anthropic-ai/sdk'
import { listMeetings, listDecisioni, listDocumenti, readText, readBase64, isText } from './drive'
import { tipoLabel, statoLabel } from './config'
import { catLabelOf } from './Documenti'

export const MODEL = 'claude-opus-5-5'
const PREZZO_INPUT = 4 // $ per milione di token
const PREZZO_CACHE_WRITE = 5
const PREZZO_CACHE_READ = 0.2
const PREZZO_OUTPUT = 20
export const LIMITE_TOKEN = 900_000 // margine sotto il limite di 1M
const LIMITE_PDF_MB = 20 // le richieste non possono superare 32 MB

// --- chiave API, salvata solo in questo browser -----------------------------
const KEY = 'claudeApiKey'
export const getApiKey = () => { try { return localStorage.getItem(KEY) || '' } catch { return '' } }
export const setApiKey = (k) => { try { k ? localStorage.setItem(KEY, k.trim()) : localStorage.removeItem(KEY) } catch { /* ignore */ } }

const client = () => new Anthropic({ apiKey: getApiKey(), dangerouslyAllowBrowser: true })

// --- raccolta del materiale --------------------------------------------------
const isPdf = (f) => f.mimeType === 'application/pdf' || /\.pdf$/i.test(f.name)

async function inParallelo(items, n, fn) {
  const out = new Array(items.length)
  let i = 0
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]) }
  }))
  return out
}

async function raccogliStudente(s, { includiPdf }, pdfBudget) {
  const [meetings, decisioni, docs] = await Promise.all([listMeetings(s), listDecisioni(s), listDocumenti(s)])
  const nome = `${s.cognome} ${s.nome}`
  const righe = [`# STUDENTE: ${nome} (${tipoLabel(s.tipo)}, ${statoLabel(s.stato)})`]
  const campi = [
    ['Argomento', s.argomento], ['Email', s.email], ['Matricola', s.matricola], ['Corso di studio', s.corsoDiStudio],
    ['Correlatori', s.correlatori], ['Data inizio', s.dataInizio], ['Fine prevista', s.dataFinePrevista], ['Note', s.note],
  ]
  campi.filter(([, v]) => v).forEach(([k, v]) => righe.push(`${k}: ${v}`))

  righe.push('', `## Decisioni (${decisioni.length})`)
  decisioni.forEach((d) => righe.push(`- [${d.data}] ${d.fatta ? '(completata) ' : '(da fare) '}${d.testo}${d.meetingTitolo ? ` — dal meeting: ${d.meetingTitolo}` : ''}`))

  righe.push('', `## Meeting (${meetings.length}, dal più recente)`)
  const nonLetti = []
  for (const m of meetings) {
    righe.push('', `### Meeting del ${m.data}${m.titolo ? ` — ${m.titolo}` : ''}`)
    const testi = m.files.filter(isText)
    const altri = m.files.filter((f) => !isText(f))
    const contenuti = await inParallelo(testi, 4, (f) => readText(f.id).catch(() => '(file non leggibile)'))
    testi.forEach((f, k) => {
      const tipo = f.appProperties?.tipo === 'trascrizione' ? 'Trascrizione' : f.appProperties?.tipo === 'note' ? 'Note' : 'File di testo'
      righe.push(`#### ${tipo}: ${f.name}`, contenuti[k].trim())
    })
    if (altri.length) righe.push(`Altri file allegati: ${altri.map((f) => f.name).join(', ')}`)
  }

  righe.push('', `## Documenti (${docs.length})`)
  const pdf = []
  for (const d of docs) {
    righe.push(`- [${d.data}] ${catLabelOf(d.categoria)}: ${d.name}${d.description ? ` — nota: ${d.description}` : ''}`)
    if (isText(d)) {
      const t = await readText(d.id).catch(() => '')
      if (t) righe.push(`  Contenuto:\n${t.trim()}`)
    } else if (includiPdf && isPdf(d)) {
      const mb = Number(d.size || 0) / 1e6
      if (pdfBudget.mb + mb > LIMITE_PDF_MB) { nonLetti.push(`${nome}: ${d.name}`); continue }
      pdfBudget.mb += mb
      pdf.push({ titolo: `${nome} — ${catLabelOf(d.categoria)}: ${d.name} (${d.data})`, data: await readBase64(d.id) })
    }
  }

  return { testo: righe.join('\n'), pdf, nonLetti, meeting: meetings.length, documenti: docs.length }
}

// Restituisce i blocchi da inviare a Claude e qualche statistica
export async function caricaArchivio(studenti, opzioni, onProgress = () => {}) {
  const pdfBudget = { mb: 0 }
  const parti = []
  for (let k = 0; k < studenti.length; k++) {
    onProgress(`Lettura da Drive: ${studenti[k].cognome} ${studenti[k].nome} (${k + 1}/${studenti.length})…`)
    parti.push(await raccogliStudente(studenti[k], opzioni, pdfBudget))
  }
  const oggi = new Date().toISOString().slice(0, 10)
  const blocks = [
    { type: 'text', text: `ARCHIVIO STUDENTI (estratto da Google Drive il ${oggi})\n\n${parti.map((p) => p.testo).join('\n\n---\n\n')}` },
    ...parti.flatMap((p) => p.pdf).map((d) => ({
      type: 'document',
      title: d.titolo,
      source: { type: 'base64', media_type: 'application/pdf', data: d.data },
    })),
  ]
  blocks[blocks.length - 1].cache_control = { type: 'ephemeral' }
  onProgress('Calcolo delle dimensioni…')
  const { input_tokens } = await client().messages.countTokens({
    model: MODEL,
    system: SYSTEM,
    messages: [{ role: 'user', content: [...blocks, { type: 'text', text: '?' }] }],
  })
  return {
    blocks,
    token: input_tokens,
    studenti: studenti.length,
    meeting: parti.reduce((n, p) => n + p.meeting, 0),
    documenti: parti.reduce((n, p) => n + p.documenti, 0),
    pdf: parti.reduce((n, p) => n + p.pdf.length, 0),
    pdfNonLetti: parti.flatMap((p) => p.nonLetti),
  }
}

export const costoStimato = (token) => ({
  prima: (token * PREZZO_CACHE_WRITE) / 1e6,
  successive: (token * PREZZO_CACHE_READ) / 1e6,
})

export function costoRisposta(usage) {
  if (!usage) return 0
  return ((usage.input_tokens || 0) * PREZZO_INPUT + (usage.cache_creation_input_tokens || 0) * PREZZO_CACHE_WRITE
    + (usage.cache_read_input_tokens || 0) * PREZZO_CACHE_READ + (usage.output_tokens || 0) * PREZZO_OUTPUT) / 1e6
}

// --- domanda -------------------------------------------------------------------
const SYSTEM = `Sei l'assistente di un professore universitario che segue tesisti (triennale, magistrale), dottorandi e stagisti.
Nel primo messaggio dell'utente trovi l'archivio completo: per ogni studente anagrafica, decisioni, meeting (note e trascrizioni) e documenti; eventuali PDF (tesi, paper) sono allegati come documenti.

Come rispondere:
- Rispondi in italiano, in modo diretto e conciso: prima la risposta, poi i dettagli.
- Basati solo sull'archivio. Se un'informazione non c'è, dillo chiaramente invece di supporre.
- Indica sempre da dove viene ogni informazione, tra parentesi quadre, ad esempio [Rossi Mario, meeting del 2026-11-20] o [Bianchi Anna, decisioni] o [Verdi Luca, tesi_v2.pdf].
- Quando confronti più studenti o elenchi situazioni, usa un elenco puntato con "- ".
- Formattazione: solo paragrafi, elenchi con "- " e **grassetto**. Niente tabelle né titoli.`

export async function chiedi({ archivio, storia, domanda, onText }) {
  const oggi = new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const messages = [
    { role: 'user', content: [...archivio.blocks, { type: 'text', text: `Oggi è ${oggi}.\n\n${storia[0]?.domanda ?? domanda}` }] },
  ]
  // conversazione già avvenuta: le domande successive vedono anche le risposte precedenti
  storia.forEach((t, k) => {
    messages.push({ role: 'assistant', content: t.risposta || '(nessuna risposta)' })
    messages.push({ role: 'user', content: k + 1 < storia.length ? storia[k + 1].domanda : domanda })
  })

  const stream = client().beta.messages.stream({
    model: MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium' },
    cache_control: { type: 'ephemeral' },
    system: SYSTEM,
    messages,
  })
  stream.on('text', (_delta, snapshot) => onText(snapshot))
  const msg = await stream.finalMessage()
  const testo = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('')
  if (msg.stop_reason === 'refusal') {
    return { testo: testo || 'Claude non ha potuto rispondere a questa domanda. Prova a riformularla.', costo: costoRisposta(msg.usage) }
  }
  return { testo, costo: costoRisposta(msg.usage), troncata: msg.stop_reason === 'max_tokens' }
}

export function messaggioErrore(e) {
  if (e instanceof Anthropic.AuthenticationError) return 'Chiave API non valida. Controllala nelle impostazioni qui sotto.'
  if (e instanceof Anthropic.PermissionDeniedError) return 'La chiave API non ha i permessi necessari.'
  if (e instanceof Anthropic.RateLimitError) return 'Troppe richieste in poco tempo, o credito esaurito. Riprova tra un minuto o controlla il credito su console.anthropic.com.'
  if (e instanceof Anthropic.BadRequestError) {
    if (/credit balance/i.test(e.message)) return 'Credito API esaurito: ricaricalo su console.anthropic.com (Billing).'
    return `Richiesta non valida: ${e.message}`
  }
  if (e instanceof Anthropic.APIConnectionError) return 'Impossibile contattare Claude. Controlla la connessione.'
  if (e instanceof Anthropic.APIError) return `Errore di Claude (${e.status}): ${e.message}`
  return e.message || String(e)
}
