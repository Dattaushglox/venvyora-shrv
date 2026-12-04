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
  // Supabase down or unreachable is not the user's fault: 503, so the client does not ask them to sign in again
  if (error && (error.name === 'AuthRetryableFetchError' || !error.status || error.status >= 500))
    return res.status(503).json({ error: 'Sign-in service unreachable. Check SUPABASE_URL and that the Supabase project is running, then try again.' })
  if (error || !data.user) return res.status(401).json({ error: 'Invalid token' })
  req.user = data.user
  req.db = supabaseAsUser(token)
  // service key set but anon key missing: user data would silently be unavailable, so say what is wrong
  if (!req.db) return res.status(503).json({ error: 'Server is missing SUPABASE_ANON_KEY. Add it to server/.env and restart the API.' })
  next()
}

/** Same as requireAuth, but never blocks — useful for public AI demos. */
export async function optionalAuth(req, res, next) {
  if (!req.headers.authorization) return next()
  return requireAuth(req, res, next)
}
