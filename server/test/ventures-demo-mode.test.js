// No Supabase env at all (demo mode): data routes must say so, never pretend anything was saved.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'

delete process.env.SUPABASE_URL
delete process.env.SUPABASE_SERVICE_ROLE_KEY
delete process.env.SUPABASE_ANON_KEY

let server, base, requireAuth
before(async () => {
  const { default: dataRoutes } = await import('../src/routes/data.js')
  ;({ requireAuth } = await import('../src/middleware/auth.js'))
  const app = express()
  app.use(express.json())
  app.use('/api/data', dataRoutes)
  await new Promise((r) => { server = app.listen(0, r) })
  base = `http://127.0.0.1:${server.address().port}/api/data`
})
after(() => server?.close())

test('demo mode: requireAuth lets the request through as the demo user', async () => {
  const req = { headers: {} }
  await requireAuth(req, {}, () => {})
  assert.equal(req.user.id, '00000000-0000-0000-0000-000000000000')
  assert.equal(req.db, undefined)
})

test('demo mode: every ventures call is 503 "demo mode", so the client keeps ideas in the browser and says so', async () => {
  for (const [method, path, body] of [['GET', '/ventures'], ['POST', '/ventures', { id: 'x' }], ['PATCH', '/ventures/x', { name: 'y' }], ['DELETE', '/ventures/x']]) {
    const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
    assert.equal(res.status, 503, `${method} ${path}`)
    assert.deepEqual(await res.json(), { error: 'Supabase not configured (demo mode)' })
  }
})
