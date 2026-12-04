/*
 * Model feature (plan v2, Stream B). Mounted at /api/model.
 *
 *   POST /api/model/council   four analysts on Gemini + a judge on a different family
 *     body: { input: { ...aiContext(venture, results), engine_verdict, strategies, failure_causes } }
 *     200:  { data: { analysts, judge, status, notes } }
 */
import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { optionalAuth } from '../../middleware/auth.js'
import { convene } from './council.js'

const router = Router()
// /api/ai has its own limiter in core; this feature needs its own. One council = 5 LLM calls.
router.use(rateLimit({ windowMs: 60_000, limit: 12 }))

const MAX_INPUT = 60_000 // characters of JSON

router.post('/council', optionalAuth, async (req, res) => {
  const input = req.body?.input
  if (!input || typeof input !== 'object' || Array.isArray(input))
    return res.status(400).json({ error: 'Send { input: { ...aiContext(venture, results), engine_verdict } }.' })
  if (!Array.isArray(input.assumptions) || !input.assumptions.length)
    return res.status(400).json({ error: 'input.assumptions is missing. Build the assumption sheet first.' })
  if (JSON.stringify(input).length > MAX_INPUT)
    return res.status(413).json({ error: 'Input is too large. Send the simulation summary, not raw runs.' })

  try {
    const data = await convene(input)
    res.json({ data })
  } catch (e) {
    res.status(503).json({ error: e.message })
  }
})

export default { id: 'model', router, tables: [] }
