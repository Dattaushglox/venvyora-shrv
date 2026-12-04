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

r.get('/:table', async (req, res) => {
  if (!req.db) return noDb(res)
  const { limit = 100, order = 'created_at' } = req.query
  const cap = Math.min(+limit || 100, 5000)
  const { data, error } = await req.db.from(req.params.table).select('*').order(order, { ascending: false }).limit(cap)
  if (error) return res.status(400).json({ error: error.message })
  res.json(data)
})

r.post('/:table', async (req, res) => {
  if (!req.db) return noDb(res)
  const rows = (Array.isArray(req.body) ? req.body : [req.body]).map((x) => ({ ...x, user_id: req.user.id }))
  const { data, error } = await req.db.from(req.params.table).insert(rows).select()
  if (error) return res.status(400).json({ error: error.message })
  res.status(201).json(data)
})

// delete ALL of the user's rows in a table (RLS limits it to their own) — used by "replace statement"
r.delete('/:table', async (req, res) => {
  if (!req.db) return noDb(res)
  const { error } = await req.db.from(req.params.table).delete().eq('user_id', req.user.id)
  if (error) return res.status(400).json({ error: error.message })
  res.status(204).end()
})

r.patch('/:table/:id', async (req, res) => {
  if (!req.db) return noDb(res)
  const { data, error } = await req.db.from(req.params.table).update(req.body).eq('id', req.params.id).select().single()
  if (error) return res.status(400).json({ error: error.message })
  res.json(data)
})

r.delete('/:table/:id', async (req, res) => {
  if (!req.db) return noDb(res)
  const { error } = await req.db.from(req.params.table).delete().eq('id', req.params.id)
  if (error) return res.status(400).json({ error: error.message })
  res.status(204).end()
})

export default r
