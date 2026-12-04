// Service key set but SUPABASE_ANON_KEY missing: a signed-in user's data cannot be reached as that user.
// The server must say which key is missing instead of answering "demo mode".
import { test, after } from 'node:test'
import assert from 'node:assert/strict'

const SB = 'https://fake-project.supabase.co'
process.env.SUPABASE_URL = SB
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-secret'
delete process.env.SUPABASE_ANON_KEY

const realFetch = globalThis.fetch
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' ? input : input.url)
  if (url.origin !== SB) return realFetch(input, init)
  return new Response(JSON.stringify({ id: 'aaaaaaaa-0000-4000-8000-00000000000a', aud: 'authenticated' }), { status: 200, headers: { 'Content-Type': 'application/json' } })
}
after(() => { globalThis.fetch = realFetch })

test('missing SUPABASE_ANON_KEY: 503 naming the key, and next() is not called', async () => {
  const { requireAuth } = await import('../src/middleware/auth.js')
  let status, body, nextCalled = false
  const res = { status(s) { status = s; return this }, json(b) { body = b; return this } }
  await requireAuth({ headers: { authorization: 'Bearer valid' } }, res, () => { nextCalled = true })
  assert.equal(status, 503)
  assert.match(body.error, /SUPABASE_ANON_KEY/)
  assert.equal(nextCalled, false)
})
