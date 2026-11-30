// Archivio su Google Drive.
// Struttura:
//   Tesisti/
//     Rossi Mario (Magistrale)/
//       studente.json      <- anagrafica
//       ...                <- (fasi successive) meeting, decisioni, papers, tesi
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

function multipart(metadata, content) {
  const boundary = 'studenti' + Math.random().toString(36).slice(2)
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(content, null, 2)}\r\n` +
    `--${boundary}--`
  return { body, contentType: `multipart/related; boundary=${boundary}` }
}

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
  const { body, contentType } = multipart(
    { name: STUDENT_FILE, parents: [folder.id], mimeType: 'application/json', appProperties: { studentiApp: 'studente', studenteId: data.id } },
    data,
  )
  const file = await request(`${UPLOAD}/files?uploadType=multipart&fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': contentType },
    body,
  })
  return { ...data, fileId: file.id, folderId: folder.id }
}

export async function updateStudent(student) {
  const data = { ...clean(student), aggiornatoIl: new Date().toISOString() }
  await request(`${UPLOAD}/files/${student.fileId}?uploadType=media`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data, null, 2),
  })
  if (student.folderId) {
    await request(`${API}/files/${student.folderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: folderNameFor(data) }),
    })
  }
  return { ...data, fileId: student.fileId, folderId: student.folderId }
}

export const folderUrl = (id) => `https://drive.google.com/drive/folders/${id}`
