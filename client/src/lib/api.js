import { supabase } from './supabase.js'

// In dev, Vite proxies /api → :5000. In prod / Electron set VITE_API_URL.
const BASE = import.meta.env.VITE_API_URL || ''

async function authHeader() {
  if (!supabase) return {}
  const { data } = await supabase.auth.getSession()
  const t = data.session?.access_token
  return t ? { Authorization: `Bearer ${t}` } : {}
}

export async function api(path, { method = 'GET', body, headers } = {}) {
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(await authHeader()), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || res.statusText)
  return data
}

/**
 * Stream an LLM reply token-by-token (Server-Sent Events from /api/ai/stream).
 *   await streamChat({ messages, task: 'chat' }, (token) => setText(t => t + token))
 */
export async function streamChat(payload, onToken, signal) {
  const res = await fetch(`${BASE}/api/ai/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
    body: JSON.stringify(payload),
    signal,
  })
  if (!res.ok || !res.body) throw new Error(`Stream failed: ${res.status}`)
  const reader = res.body.getReader()
  const dec = new TextDecoder()
  let buf = ''
  let meta = null
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    const events = buf.split('\n\n')
    buf = events.pop()
    for (const ev of events) {
      const line = ev.replace(/^data: /, '').trim()
      if (!line) continue
      const msg = JSON.parse(line)
      if (msg.token) onToken(msg.token)
      if (msg.meta) meta = msg.meta
      if (msg.error) throw new Error(msg.error)
    }
  }
  return meta // { provider, model, ms }
}
