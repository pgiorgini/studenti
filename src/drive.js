// Archivio su Google Drive.
// Struttura:
//   Tesisti/
//     Rossi Mario (Magistrale)/
//       studente.json      <- anagrafica
//       decisioni.json     <- elenco delle decisioni (usato dall'app)
//       Decisioni.md       <- stesso elenco, leggibile (rigenerato a ogni modifica)
//       Documenti/         <- tesi, paper e altri file caricati fuori dai meeting
//       Meeting/
//         2026-12-01 - Revisione capitolo 2/
//           Note.md, Trascrizione.txt, file caricati…
import { getToken } from './auth'
import { ROOT_FOLDER_NAME, tipoLabel } from './config'

const API = 'https://www.googleapis.com/drive/v3'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3'
const FOLDER_MIME = 'application/vnd.google-apps.folder'
const STUDENT_FILE = 'studente.json'

async function request(url, options = {}) {
  const token = await getToken()
  const res = await fetch(url, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, ...(options.headers || {}) },
  })
  if (!res.ok) {
    let msg = `${res.status} ${res.statusText}`
    try {
      const body = await res.json()
      msg = body?.error?.message || msg
    } catch { /* ignore */ }
    throw new Error(`Errore Google Drive: ${msg}`)
  }
  return res.status === 204 ? null : res.json()
}

const q = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")

async function listFiles(query, fields = 'files(id,name,parents,modifiedTime)') {
  const files = []
  let pageToken = ''
  do {
    const params = new URLSearchParams({ q: query, fields: `nextPageToken,${fields}`, pageSize: '1000', spaces: 'drive' })
    if (pageToken) params.set('pageToken', pageToken)
    const data = await request(`${API}/files?${params}`)
    files.push(...(data.files || []))
    pageToken = data.nextPageToken
  } while (pageToken)
  return files
}

async function createFolder(name, parentId, appProperties = {}) {
  return request(`${API}/files?fields=id,name`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, mimeType: FOLDER_MIME, parents: parentId ? [parentId] : undefined, appProperties }),
  })
}

// Carica un nuovo file (testo o Blob/File) con i suoi metadati.
async function uploadFile(metadata, content, mimeType) {
  const boundary = 'studenti' + Math.random().toString(36).slice(2)
  const type = mimeType || content?.type || 'application/octet-stream'
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ ...metadata, mimeType: type })}\r\n`,
    `--${boundary}\r\nContent-Type: ${type}\r\n\r\n`,
    content,
    `\r\n--${boundary}--`,
  ])
  return request(`${UPLOAD}/files?uploadType=multipart&fields=${FILE_FIELDS}`, {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  })
}

async function overwriteFile(fileId, content, mimeType) {
  return request(`${UPLOAD}/files/${fileId}?uploadType=media&fields=id`, {
    method: 'PATCH',
    headers: { 'Content-Type': mimeType },
    body: content,
  })
}

const FILE_FIELDS = 'id,name,mimeType,parents,appProperties,webViewLink,createdTime,size'

let rootIdPromise = null
export function getRootFolderId() {
  if (!rootIdPromise) {
    rootIdPromise = (async () => {
      const found = await listFiles(
        `name='${q(ROOT_FOLDER_NAME)}' and mimeType='${FOLDER_MIME}' and appProperties has { key='studentiApp' and value='root' } and trashed=false`,
      )
      if (found.length) return found[0].id
      const folder = await createFolder(ROOT_FOLDER_NAME, null, { studentiApp: 'root' })
      return folder.id
    })().catch((e) => {
      rootIdPromise = null
      throw e
    })
  }
  return rootIdPromise
}

export function folderNameFor(s) {
  return `${s.cognome} ${s.nome} (${tipoLabel(s.tipo)})`.trim()
}

export async function listStudents() {
  await getRootFolderId()
  const files = await listFiles(
    `name='${STUDENT_FILE}' and appProperties has { key='studentiApp' and value='studente' } and trashed=false`,
  )
  const students = await Promise.all(
    files.map(async (f) => {
      const data = await request(`${API}/files/${f.id}?alt=media`)
      return { ...data, fileId: f.id, folderId: f.parents?.[0] }
    }),
  )
  return students.sort((a, b) => `${a.cognome} ${a.nome}`.localeCompare(`${b.cognome} ${b.nome}`, 'it'))
}

function clean(student) {
  // eslint-disable-next-line no-unused-vars
  const { fileId, folderId, ...data } = student
  return data
}

export async function createStudent(student) {
  const rootId = await getRootFolderId()
  const now = new Date().toISOString()
  const data = { ...clean(student), id: crypto.randomUUID(), creatoIl: now, aggiornatoIl: now }
  const folder = await createFolder(folderNameFor(data), rootId, { studentiApp: 'cartella-studente', studenteId: data.id })
  const file = await uploadFile(
    { name: STUDENT_FILE, parents: [folder.id], appProperties: { studentiApp: 'studente', studenteId: data.id } },
    JSON.stringify(data, null, 2),
    'application/json',
  )
  return { ...data, fileId: file.id, folderId: folder.id }
}

export async function updateStudent(student) {
  const data = { ...clean(student), aggiornatoIl: new Date().toISOString() }
  await overwriteFile(student.fileId, JSON.stringify(data, null, 2), 'application/json')
  if (student.folderId) {
    await request(`${API}/files/${student.folderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: folderNameFor(data) }),
    })
  }
  return { ...data, fileId: student.fileId, folderId: student.folderId }
}

// ---------------------------------------------------------------------------
// Meeting
// Ogni meeting è una sottocartella di "Meeting/" nella cartella dello studente.
// La data è salvata nelle appProperties, il titolo nella descrizione della cartella.

const byStudent = (kind, studenteId) =>
  `appProperties has { key='studentiApp' and value='${kind}' } and appProperties has { key='studenteId' and value='${q(studenteId)}' } and trashed=false`

async function findOrCreateFolder(kind, name, parentId, studenteId) {
  const found = await listFiles(`mimeType='${FOLDER_MIME}' and ${byStudent(kind, studenteId)}`)
  if (found.length) return found[0].id
  const folder = await createFolder(name, parentId, { studentiApp: kind, studenteId })
  return folder.id
}

const meetingFolderName = (data, titolo) => `${data}${titolo ? ' - ' + titolo : ''}`.replace(/[\\/]/g, '-')

export async function listMeetings(student) {
  const [folders, files] = await Promise.all([
    listFiles(`mimeType='${FOLDER_MIME}' and ${byStudent('meeting', student.id)}`, 'files(id,name,description,appProperties,createdTime)'),
    listFiles(byStudent('meeting-file', student.id), `files(${FILE_FIELDS})`),
  ])
  return folders
    .map((f) => ({
      id: f.id,
      data: f.appProperties?.data || f.createdTime.slice(0, 10),
      titolo: f.description || '',
      files: files.filter((x) => x.parents?.includes(f.id)).sort((a, b) => a.name.localeCompare(b.name, 'it')),
    }))
    .sort((a, b) => b.data.localeCompare(a.data))
}

// files: [{ file: File, tipo: 'trascrizione'|'note'|'altro' }]
// testi: [{ name, text, tipo }] per note/trascrizioni scritte o incollate nell'app
export async function createMeeting(student, { data, titolo, files = [], testi = [] }) {
  const meetingRoot = await findOrCreateFolder('cartella-meeting', 'Meeting', student.folderId, student.id)
  const folder = await request(`${API}/files?fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: meetingFolderName(data, titolo),
      description: titolo,
      mimeType: FOLDER_MIME,
      parents: [meetingRoot],
      appProperties: { studentiApp: 'meeting', studenteId: student.id, data },
    }),
  })
  await addMeetingFiles(student, folder.id, { files, testi })
  return folder.id
}

export async function addMeetingFiles(student, meetingId, { files = [], testi = [] }) {
  const meta = (name, tipo) => ({ name, parents: [meetingId], appProperties: { studentiApp: 'meeting-file', studenteId: student.id, tipo } })
  for (const t of testi) await uploadFile(meta(t.name, t.tipo), t.text, 'text/plain')
  for (const f of files) await uploadFile(meta(f.file.name, f.tipo), f.file)
}

// Sposta nel cestino di Drive (recuperabile da lì per 30 giorni)
export async function trashFile(id) {
  await request(`${API}/files/${id}?fields=id`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trashed: true }),
  })
}

export async function readText(fileId) {
  const token = await getToken()
  const res = await fetch(`${API}/files/${fileId}?alt=media`, { headers: { Authorization: `Bearer ${token}` } })
  if (!res.ok) throw new Error(`Errore Google Drive: ${res.status}`)
  return res.text()
}

export const isText = (f) => /^text\//.test(f.mimeType) || /\.(md|txt)$/i.test(f.name)

// ---------------------------------------------------------------------------
// Documenti: file caricati senza un meeting (versioni della tesi, paper…).
// La nota di testo è salvata nella descrizione del file, visibile anche su Drive.

export async function listDocumenti(student) {
  const files = await listFiles(byStudent('documento', student.id), `files(${FILE_FIELDS},description)`)
  return files
    .map((f) => ({ ...f, data: f.appProperties?.data || f.createdTime.slice(0, 10), categoria: f.appProperties?.categoria || 'altro' }))
    .sort((a, b) => b.data.localeCompare(a.data) || b.createdTime.localeCompare(a.createdTime))
}

export async function uploadDocumenti(student, { files, categoria, data, nota }) {
  const folderId = await findOrCreateFolder('cartella-documenti', 'Documenti', student.folderId, student.id)
  for (const file of files) {
    await uploadFile(
      { name: file.name, parents: [folderId], description: nota || undefined, appProperties: { studentiApp: 'documento', studenteId: student.id, categoria, data } },
      file,
    )
  }
}

// ---------------------------------------------------------------------------
// Decisioni: decisioni.json (per l'app) + Decisioni.md (leggibile, per la knowledge base)

async function findOne(kind, studenteId) {
  const found = await listFiles(byStudent(kind, studenteId))
  return found[0]?.id || null
}

export async function listDecisioni(student) {
  const id = await findOne('decisioni', student.id)
  if (!id) return []
  const data = await request(`${API}/files/${id}?alt=media`)
  return (Array.isArray(data) ? data : []).sort((a, b) => (b.data || '').localeCompare(a.data || ''))
}

function decisioniMarkdown(student, decisioni) {
  const righe = [...decisioni]
    .sort((a, b) => (b.data || '').localeCompare(a.data || ''))
    .map((d) => `- **${d.data}**${d.fatta ? ' ✅' : ''} ${d.testo}${d.meetingTitolo ? ` _(meeting: ${d.meetingTitolo})_` : ''}`)
  return `# Decisioni – ${student.cognome} ${student.nome}\n\n${righe.join('\n') || '_Nessuna decisione._'}\n`
}

export async function saveDecisioni(student, decisioni) {
  const props = (kind) => ({ studentiApp: kind, studenteId: student.id })
  const [jsonId, mdId] = await Promise.all([findOne('decisioni', student.id), findOne('decisioni-md', student.id)])
  const json = JSON.stringify(decisioni, null, 2)
  const md = decisioniMarkdown(student, decisioni)
  await Promise.all([
    jsonId
      ? overwriteFile(jsonId, json, 'application/json')
      : uploadFile({ name: 'decisioni.json', parents: [student.folderId], appProperties: props('decisioni') }, json, 'application/json'),
    mdId
      ? overwriteFile(mdId, md, 'text/markdown')
      : uploadFile({ name: 'Decisioni.md', parents: [student.folderId], appProperties: props('decisioni-md') }, md, 'text/markdown'),
  ])
}

export const folderUrl = (id) => `https://drive.google.com/drive/folders/${id}`

// Scarica un file come base64 (per inviare i PDF a Claude)
export async function readBase64(fileId) {
  const token = await getToken()
  const res = await fetch(`${API}/files/${fileId}?alt=media`, { headers: { Authorization: `Bearer ${token}` } })
  if (!res.ok) throw new Error(`Errore Google Drive: ${res.status}`)
  const blob = await res.blob()
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1])
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}
