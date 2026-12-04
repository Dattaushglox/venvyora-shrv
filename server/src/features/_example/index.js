/*
 * Server feature template. Copy this folder to start one:  cp -r _example my-feature
 * Everything here is mounted at /api/<id> automatically when the server starts.
 *
 *   id       URL segment: /api/<id>/...
 *   router   an Express Router with this feature's routes
 *   tables   Supabase tables this feature reads/writes through /api/data/<table> (optional)
 *
 * Use the shared pieces instead of rebuilding them:
 *   import { complete, completeJSON, stream } from '../../lib/llm.js'   // AI, with fallback
 *   import { requireAuth, optionalAuth } from '../../middleware/auth.js' // req.user, req.db
 * Keep this feature's prompts in its own prompts.js, not in lib/prompts.js.
 */
import { Router } from 'express'
import { optionalAuth } from '../../middleware/auth.js'

const router = Router()

router.get('/ping', optionalAuth, (req, res) => res.json({ ok: true, feature: 'example', user: req.user?.id ?? null }))

export default { id: 'example', router, tables: [] }
