/**
 * Google Cloud access tokens for Vertex AI, with no SDK (CLAUDE.md: never call a provider SDK directly).
 *
 * Where the token comes from, first match wins:
 *   1. Cloud Run / GCE: the metadata server, as the service's own service account (no key file anywhere).
 *   2. A credentials file, Application Default Credentials style:
 *        GOOGLE_APPLICATION_CREDENTIALS, else the file `gcloud auth application-default login` writes
 *        (~/.config/gcloud/application_default_credentials.json, or %APPDATA%\gcloud\... on Windows).
 *      type "authorized_user"  -> refresh-token grant          (local development)
 *      type "service_account"  -> signed JWT (RS256, node:crypto) grant
 *
 * Tokens live about an hour; one is cached and renewed 2 minutes before it expires. Concurrent callers share
 * one refresh. Errors say what to do next and never include a secret.
 */
import { readFileSync, existsSync } from 'node:fs'
import { createSign } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'

const SCOPE = 'https://www.googleapis.com/auth/cloud-platform'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const METADATA = 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token'
const EARLY_MS = 120_000

let cached = null // { token, expires, kind }
let inflight = null

function adcPath() {
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) return process.env.GOOGLE_APPLICATION_CREDENTIALS
  const base = process.platform === 'win32' ? join(process.env.APPDATA || '', 'gcloud') : join(homedir(), '.config', 'gcloud')
  return join(base, 'application_default_credentials.json')
}

const onGoogleCloud = () => Boolean(process.env.K_SERVICE || process.env.GCE_METADATA_HOST || process.env.GOOGLE_CLOUD_RUN)

async function fromMetadata() {
  const res = await fetch(METADATA, { headers: { 'Metadata-Flavor': 'Google' } })
  if (!res.ok) throw new Error(`metadata server ${res.status}: give the Cloud Run service account the Vertex AI User role`)
  const j = await res.json()
  return { token: j.access_token, expires: Date.now() + j.expires_in * 1000, kind: 'metadata' }
}

const b64url = (s) => Buffer.from(s).toString('base64url')

async function grant(body) {
  const res = await fetch(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) })
  const j = await res.json().catch(() => ({}))
  if (!res.ok || !j.access_token) throw new Error(`Google sign-in refused (${res.status} ${j.error || ''}): run "gcloud auth application-default login" again`)
  return j
}

async function fromFile(path) {
  let cred
  try { cred = JSON.parse(readFileSync(path, 'utf8')) } catch { throw new Error(`cannot read Google credentials at ${path}`) }
  if (cred.type === 'authorized_user') {
    const j = await grant({ grant_type: 'refresh_token', refresh_token: cred.refresh_token, client_id: cred.client_id, client_secret: cred.client_secret })
    return { token: j.access_token, expires: Date.now() + j.expires_in * 1000, kind: 'user' }
  }
  if (cred.type === 'service_account') {
    const now = Math.floor(Date.now() / 1000)
    const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: cred.private_key_id }))
    const claims = b64url(JSON.stringify({ iss: cred.client_email, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 }))
    const sig = createSign('RSA-SHA256').update(`${head}.${claims}`).sign(cred.private_key, 'base64url')
    const j = await grant({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claims}.${sig}` })
    return { token: j.access_token, expires: Date.now() + j.expires_in * 1000, kind: 'service_account' }
  }
  throw new Error(`unsupported Google credential type "${cred.type}"`)
}

async function fetchToken() {
  if (onGoogleCloud()) return fromMetadata()
  const path = adcPath()
  if (existsSync(path)) return fromFile(path)
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) throw new Error('GOOGLE_APPLICATION_CREDENTIALS points to a file that does not exist')
  throw new Error('no Google credentials: run "gcloud auth application-default login", or set GOOGLE_APPLICATION_CREDENTIALS')
}

/** A valid access token, cached until 2 minutes before it expires. */
export async function googleAccessToken() {
  if (cached && cached.expires - EARLY_MS > Date.now()) return cached.token
  inflight ||= fetchToken().then((t) => { cached = t; return t }).finally(() => { inflight = null })
  return (await inflight).token
}

/** How the current token was obtained ('metadata' | 'user' | 'service_account' | null); user tokens need a quota project header. */
export const googleTokenKind = () => cached?.kind ?? null

/** For tests. */
export function resetGoogleTokenCache() { cached = null; inflight = null }
