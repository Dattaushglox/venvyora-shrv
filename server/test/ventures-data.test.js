// /api/data/ventures through the real Express route, auth middleware and supabase-js,
// against a fake Supabase (fetch is stubbed: auth /auth/v1/user and PostgREST /rest/v1/*).
// The fake applies the ventures policy (auth.uid() = user_id) so the server's use of the user's token can be checked;
// the policy itself is verified on a real database by supabase/tests/ventures_rls.sql.
import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'

const SB = 'https://fake-project.supabase.co'
const SERVICE = 'service-role-secret-do-not-leak'
const ANON = 'anon-public-key'
process.env.SUPABASE_URL = SB
process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE
process.env.SUPABASE_ANON_KEY = ANON

const A = 'aaaaaaaa-0000-4000-8000-00000000000a'
const B = 'bbbbbbbb-0000-4000-8000-00000000000b'
const TOKENS = { 'jwt-a': A, 'jwt-a-new-session': A, 'jwt-b': B }

let rows, restCalls, down
const realFetch = globalThis.fetch
const json = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url)
  if (url.origin !== SB) return realFetch(input, init)
  const headers = new Headers(init.headers)
  const bearer = headers.get('authorization')?.replace('Bearer ', '')
  const method = (init.method || 'GET').toUpperCase()

  if (url.pathname === '/auth/v1/user') {
    if (down.auth) throw new TypeError('fetch failed')
    const id = TOKENS[bearer]
    return id ? json(200, { id, aud: 'authenticated', email: `${id.slice(0, 1)}@example.invalid` }) : json(401, { code: 401, error_code: 'bad_jwt', msg: 'invalid JWT' })
  }

  restCalls.push({ path: url.pathname, method, bearer, apikey: headers.get('apikey') })
  if (down.rest) throw new TypeError('fetch failed')
  const table = url.pathname.replace('/rest/v1/', '')
  if (table !== 'ventures') return json(404, { code: 'PGRST205', message: `Could not find the table 'public.${table}' in the schema cache` })
  const uid = TOKENS[bearer] // anon key or service key as bearer = no user here (service key must never be used for user data)
  const eq = (k) => url.searchParams.get(k)?.replace(/^eq\./, '')
  const mine = (r) => r.user_id === uid && (!eq('id') || r.id === eq('id')) && (!eq('user_id') || r.user_id === eq('user_id'))
  const single = headers.get('accept')?.includes('vnd.pgrst.object')

  if (method === 'GET') {
    const [col] = (url.searchParams.get('order') || 'created_at.desc').split('.')
    const out = rows.filter(mine).sort((x, y) => String(y[col]).localeCompare(String(x[col])))
    return json(200, out.slice(0, +url.searchParams.get('limit') || 1000))
  }
  if (method === 'POST') {
    const body = JSON.parse(init.body)
    for (const r of body) {
      if (!uid || r.user_id !== uid) return json(403, { code: '42501', message: 'new row violates row-level security policy for table "ventures"' })
      if (!r.id) return json(400, { code: '23502', message: 'null value in column "id" of relation "ventures" violates not-null constraint' })
      if (rows.some((x) => x.user_id === r.user_id && x.id === r.id)) return json(409, { code: '23505', message: 'duplicate key value violates unique constraint "ventures_pkey"' })
    }
    const now = new Date().toISOString()
    const added = body.map((r) => ({ name: null, data: {}, created_at: now, updated_at: now, ...r }))
    rows.push(...added)
    return json(201, added)
  }
  if (method === 'PATCH') {
    const body = JSON.parse(init.body)
    const hit = rows.filter(mine)
    if (body.user_id && body.user_id !== uid && hit.length) return json(403, { code: '42501', message: 'new row violates row-level security policy for table "ventures"' })
    hit.forEach((r) => Object.assign(r, body))
    if (single && hit.length !== 1) return json(406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: `The result contains ${hit.length} rows` })
    return json(200, single ? hit[0] : hit)
  }
  if (method === 'DELETE') {
    rows = rows.filter((r) => !mine(r))
    return json(204)
  }
  return json(405, { message: 'method' })
}

let server, base
before(async () => {
  const { default: dataRoutes } = await import('../src/routes/data.js')
  const app = express()
  app.use(express.json())
  app.use('/api/data', dataRoutes)
  await new Promise((r) => { server = app.listen(0, r) })
  base = `http://127.0.0.1:${server.address().port}/api/data`
})
after(() => { server?.close(); globalThis.fetch = realFetch })
beforeEach(() => {
  restCalls = []
  down = { auth: false, rest: false }
  rows = [{ id: 'b-only', user_id: B, name: 'B idea', data: { name: 'B idea' }, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' }]
})

const call = async (method, path, { token, body } = {}) => {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  return { status: res.status, body: text ? JSON.parse(text) : null, text }
}
const venture = (id, extra = {}) => ({ id, name: `Idea ${id}`, data: { id, name: `Idea ${id}`, city: 'Chennai', template: 'kitchen' }, updated_at: '2026-12-05T10:00:00Z', ...extra })

test('unauthenticated: no token is 401, a bad token is 401, and the database is never queried', async () => {
  assert.equal((await call('GET', '/ventures')).status, 401)
  const bad = await call('GET', '/ventures', { token: 'forged' })
  assert.equal(bad.status, 401)
  assert.deepEqual(bad.body, { error: 'Invalid token' })
  assert.equal(restCalls.length, 0)
})

test('create: the owner comes from the token, never from the body', async () => {
  const r = await call('POST', '/ventures', { token: 'jwt-a', body: venture('kitchen-1', { user_id: B }) })
  assert.equal(r.status, 201)
  assert.equal(r.body[0].user_id, A)
  assert.equal(rows.find((x) => x.id === 'kitchen-1').user_id, A)
})

test('create: the batch the client sends on first sign-in is stored for that user', async () => {
  const r = await call('POST', '/ventures', { token: 'jwt-a', body: [venture('one'), venture('two')] })
  assert.equal(r.status, 201)
  assert.deepEqual(rows.filter((x) => x.user_id === A).map((x) => x.id).sort(), ['one', 'two'])
})

test('retrieve: each user gets only their own ventures, newest first', async () => {
  await call('POST', '/ventures', { token: 'jwt-a', body: [venture('old', { updated_at: '2026-12-01T00:00:00Z' }), venture('new', { updated_at: '2026-12-05T00:00:00Z' })] })
  const a = await call('GET', '/ventures?limit=500&order=updated_at', { token: 'jwt-a' })
  assert.equal(a.status, 200)
  assert.deepEqual(a.body.map((x) => x.id), ['new', 'old'])
  const b = await call('GET', '/ventures', { token: 'jwt-b' })
  assert.deepEqual(b.body.map((x) => x.id), ['b-only'])
})

test('persistence across sessions: a new sign-in (new token, same user) sees the saved ventures', async () => {
  await call('POST', '/ventures', { token: 'jwt-a', body: venture('kept') })
  const later = await call('GET', '/ventures', { token: 'jwt-a-new-session' })
  assert.deepEqual(later.body.map((x) => x.id), ['kept'])
})

test('update: the owner can change their venture; the response is the updated row', async () => {
  await call('POST', '/ventures', { token: 'jwt-a', body: venture('k') })
  const r = await call('PATCH', '/ventures/k', { token: 'jwt-a', body: { name: 'Renamed', data: { name: 'Renamed' } } })
  assert.equal(r.status, 200)
  assert.equal(r.body.name, 'Renamed')
  assert.equal(rows.find((x) => x.id === 'k').data.name, 'Renamed')
})

test('update: user_id in the body is ignored, so a venture cannot be handed to someone else', async () => {
  await call('POST', '/ventures', { token: 'jwt-a', body: venture('k') })
  const r = await call('PATCH', '/ventures/k', { token: 'jwt-a', body: { user_id: B, name: 'x' } })
  assert.equal(r.status, 200)
  assert.equal(rows.find((x) => x.id === 'k').user_id, A)
})

test('ownership isolation: another user\'s venture is "Not found" to update and untouched by delete', async () => {
  const p = await call('PATCH', '/ventures/b-only', { token: 'jwt-a', body: { name: 'hijack' } })
  assert.equal(p.status, 404)
  assert.deepEqual(p.body, { error: 'Not found' })
  assert.equal((await call('DELETE', '/ventures/b-only', { token: 'jwt-a' })).status, 204)
  assert.equal((await call('DELETE', '/ventures', { token: 'jwt-a' })).status, 204)
  assert.equal(rows.find((x) => x.id === 'b-only').name, 'B idea')
})

test('missing record: updating an id that does not exist is 404', async () => {
  const r = await call('PATCH', '/ventures/nope', { token: 'jwt-a', body: { name: 'x' } })
  assert.equal(r.status, 404)
})

test('delete: the owner deletes one venture; the rest stay', async () => {
  await call('POST', '/ventures', { token: 'jwt-a', body: [venture('keep'), venture('drop')] })
  assert.equal((await call('DELETE', '/ventures/drop', { token: 'jwt-a' })).status, 204)
  assert.deepEqual((await call('GET', '/ventures', { token: 'jwt-a' })).body.map((x) => x.id), ['keep'])
})

test('invalid input: a venture with no id is 400 with the database message; a non-object patch is 400', async () => {
  const r = await call('POST', '/ventures', { token: 'jwt-a', body: { name: 'no id' } })
  assert.equal(r.status, 400)
  assert.match(r.body.error, /"id"/)
  assert.equal((await call('POST', '/ventures', { token: 'jwt-a', body: venture('d') })).status, 201)
  const again = await call('POST', '/ventures', { token: 'jwt-a', body: venture('d') })
  assert.equal(again.status, 400)
  assert.match(again.body.error, /duplicate key/)
  const arr = await call('PATCH', '/ventures/d', { token: 'jwt-a', body: [1, 2] })
  assert.equal(arr.status, 400)
  assert.deepEqual(arr.body, { error: 'Send the changes as a JSON object.' })
})

test('every database call carries the user\'s own token, never the service key', async () => {
  await call('POST', '/ventures', { token: 'jwt-a', body: venture('t') })
  await call('GET', '/ventures', { token: 'jwt-a' })
  await call('PATCH', '/ventures/t', { token: 'jwt-a', body: { name: 'y' } })
  await call('DELETE', '/ventures/t', { token: 'jwt-a' })
  assert.equal(restCalls.length, 4)
  for (const c of restCalls) {
    assert.equal(c.bearer, 'jwt-a')
    assert.equal(c.apikey, ANON)
  }
})

test('database unreachable: 503 that says what to check, no stack and no key', async () => {
  down.rest = true
  const r = await call('GET', '/ventures', { token: 'jwt-a' })
  assert.equal(r.status, 503)
  assert.match(r.body.error, /Database unreachable/)
  assert.ok(!r.text.includes(SERVICE) && !r.text.includes(ANON) && !/\n\s+at /.test(r.text))
})

test('sign-in service unreachable: 503, not "Invalid token"', async () => {
  down.auth = true
  const r = await call('GET', '/ventures', { token: 'jwt-a' })
  assert.equal(r.status, 503)
  assert.match(r.body.error, /Sign-in service unreachable/)
})

test('table missing (migration not run): 503 that says to run the migrations', async () => {
  const { allowTables } = await import('../src/routes/data.js')
  allowTables(['not_migrated'])
  const r = await call('GET', '/not_migrated', { token: 'jwt-a' })
  assert.equal(r.status, 503)
  assert.match(r.body.error, /Run the migrations/)
})

test('unknown table: 404 before any database call', async () => {
  const r = await call('GET', '/auth_users', { token: 'jwt-a' })
  assert.equal(r.status, 404)
  assert.equal(restCalls.length, 0)
})
