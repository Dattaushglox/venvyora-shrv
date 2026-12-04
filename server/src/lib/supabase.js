import { createClient } from '@supabase/supabase-js'

/** The project URL as Supabase wants it: https://<ref>.supabase.co. A pasted "API URL" (…/rest/v1/) or a trailing slash is trimmed. */
export const projectUrl = (v) => String(v || '').trim().replace(/^["']|["']$/g, '').replace(/\/(rest|auth)\/v1\/?.*$/, '').replace(/\/+$/, '')
const url = /YOUR-PROJECT/i.test(process.env.SUPABASE_URL || '') ? '' : projectUrl(process.env.SUPABASE_URL)
const service = process.env.SUPABASE_SERVICE_ROLE_KEY

// Service-role client: bypasses RLS. SERVER ONLY — never ship this key to the client.
export const supabaseAdmin = url && service
  ? createClient(url, service, { auth: { persistSession: false } })
  : null

// Per-request client that acts AS the user (RLS applies). Use for user-owned data.
export function supabaseAsUser(accessToken) {
  if (!url || !process.env.SUPABASE_ANON_KEY) return null
  return createClient(url, process.env.SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false },
  })
}
