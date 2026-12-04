import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'

// Generic CRUD over Supabase tables the user owns (RLS enforces ownership).
// Core tables are listed here; a feature adds its own with `tables: [...]` in its index.js.
const ALLOWED = new Set(['transactions', 'accounts', 'goals', 'ventures'])
export const allowTables = (names = []) => names.forEach((n) => ALLOWED.add(n))
const r = Router()

r.use(requireAuth)
r.param('table', (req, res, next, t) => (ALLOWED.has(t) ? next() : res.status(404).json({ error: 'Unknown table' })))

const noDb = (res) => res.status(503).json({ error: 'Supabase not configured (demo mode)' })

// Maps a Supabase/PostgREST failure to a status and a message that says what to do; never a stack or a key.
function fail(res, error, status) {
  if (!status) return res.status(503).json({ error: 'Database unreachable. Check SUPABASE_URL and that the Supabase project is running, then try again.' })
  if (error.code === 'PGRST116') return res.status(404).json({ error: 'Not found' })
  if (error.code === '42P01' || error.code === 'PGRST205')
    return res.status(503).json({ error: 'Table missing in the database. Run the migrations in supabase/migrations, then reload.' })
  if (error.code === '42501') return res.status(403).json({ error: 'Not allowed: you can only change your own rows.' })
  return res.status(400).json({ error: error.message })
}

r.get('/:table', async (req, res) => {
  if (!req.db) return noDb(res)
  const { limit = 100, order = 'created_at' } = req.query
  const cap = Math.min(+limit || 100, 5000)
  const { data, error, status } = await req.db.from(req.params.table).select('*').order(order, { ascending: false }).limit(cap)
  if (error) return fail(res, error, status)
  res.json(data)
})

r.post('/:table', async (req, res) => {
  if (!req.db) return noDb(res)
  const rows = (Array.isArray(req.body) ? req.body : [req.body]).map((x) => ({ ...x, user_id: req.user.id }))
  const { data, error, status } = await req.db.from(req.params.table).insert(rows).select()
  if (error) return fail(res, error, status)
  res.status(201).json(data)
})

// delete ALL of the user's rows in a table (RLS limits it to their own) — used by "replace statement"
r.delete('/:table', async (req, res) => {
  if (!req.db) return noDb(res)
  const { error, status } = await req.db.from(req.params.table).delete().eq('user_id', req.user.id)
  if (error) return fail(res, error, status)
  res.status(204).end()
})

r.patch('/:table/:id', async (req, res) => {
  if (!req.db) return noDb(res)
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) return res.status(400).json({ error: 'Send the changes as a JSON object.' })
  const { user_id: _owner, ...changes } = req.body // ownership never changes through the API (RLS also refuses it)
  const { data, error, status } = await req.db.from(req.params.table).update(changes).eq('id', req.params.id).select().single()
  if (error) return fail(res, error, status)
  res.json(data)
})

r.delete('/:table/:id', async (req, res) => {
  if (!req.db) return noDb(res)
  const { error, status } = await req.db.from(req.params.table).delete().eq('id', req.params.id)
  if (error) return fail(res, error, status)
  res.status(204).end()
})

export default r
