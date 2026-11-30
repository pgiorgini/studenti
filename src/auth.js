import { CLIENT_ID, SCOPES } from './config'

let tokenClient = null
let accessToken = null
let expiresAt = 0

function waitForGis() {
  return new Promise((resolve, reject) => {
    const start = Date.now()
    const check = () => {
      if (window.google?.accounts?.oauth2) return resolve()
      if (Date.now() - start > 10000) return reject(new Error('Impossibile caricare il login Google'))
      setTimeout(check, 100)
    }
    check()
  })
}

export async function signIn({ silent = false } = {}) {
  if (!CLIENT_ID) throw new Error('Client ID Google mancante: vedi README (VITE_GOOGLE_CLIENT_ID)')
  await waitForGis()
  return new Promise((resolve, reject) => {
    tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPES,
      callback: (resp) => {
        if (resp.error) return reject(new Error(resp.error_description || resp.error))
        accessToken = resp.access_token
        expiresAt = Date.now() + (Number(resp.expires_in) - 60) * 1000
        sessionStorage.setItem('hadSession', '1')
        resolve(accessToken)
      },
      error_callback: (err) => reject(new Error(err?.message || 'Login annullato')),
    })
    tokenClient.requestAccessToken({ prompt: silent ? '' : 'select_account' })
  })
}

export async function getToken() {
  if (accessToken && Date.now() < expiresAt) return accessToken
  return signIn({ silent: true })
}

export function signOut() {
  if (accessToken && window.google?.accounts?.oauth2) {
    window.google.accounts.oauth2.revoke(accessToken, () => {})
  }
  accessToken = null
  expiresAt = 0
  sessionStorage.removeItem('hadSession')
}
