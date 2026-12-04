import { supabaseAdmin, supabaseAsUser } from '../lib/supabase.js'

/**
 * Verifies the Supabase JWT sent as "Authorization: Bearer <token>".
 * Sets req.user and req.db (a Supabase client scoped to that user, RLS on).
 * If Supabase isn't configured (DEMO), it lets the request through with a demo user.
 */
export async function requireAuth(req, res, next) {
  if (!supabaseAdmin) {
    req.user = { id: '00000000-0000-0000-0000-000000000000', email: 'demo@local' }
    return next()
  }
  const token = req.headers.authorization?.replace('Bearer ', '')
  if (!token) return res.status(401).json({ error: 'Missing token' })
  const { data, error } = await supabaseAdmin.auth.getUser(token)
  if (error || !data.user) return res.status(401).json({ error: 'Invalid token' })
  req.user = data.user
  req.db = supabaseAsUser(token)
  next()
}

/** Same as requireAuth, but never blocks — useful for public AI demos. */
export async function optionalAuth(req, res, next) {
  if (!req.headers.authorization) return next()
  return requireAuth(req, res, next)
}
