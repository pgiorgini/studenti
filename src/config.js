export const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || ''

// drive.file: l'app vede solo i file e le cartelle che crea lei stessa.
// È il permesso più ristretto e non richiede verifiche da parte di Google.
export const SCOPES = 'https://www.googleapis.com/auth/drive.file'

// Nome della cartella principale su Drive
export const ROOT_FOLDER_NAME = 'Tesisti'

export const TIPI = [
  { value: 'triennale', label: 'Triennale' },
  { value: 'magistrale', label: 'Magistrale' },
  { value: 'phd', label: 'PhD' },
  { value: 'stage', label: 'Stage / Tirocinio' },
]

export const STATI = [
  { value: 'attivo', label: 'Attivo' },
  { value: 'concluso', label: 'Concluso' },
  { value: 'archiviato', label: 'Archiviato' },
]

export const tipoLabel = (v) => TIPI.find((t) => t.value === v)?.label || v
export const statoLabel = (v) => STATI.find((s) => s.value === v)?.label || v
