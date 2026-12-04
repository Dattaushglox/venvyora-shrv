/*
 * Venvyora agents — mounted at /api/agents.
 *
 *   GET  /roles               the six agents: name, job, task route and the exact system prompt each one is given
 *   POST /council             { context }          four analysts + judge, verdict capped by the engine
 *   POST /run/:agent          { context }          one analyst or the judge on its own
 *   POST /build               { idea, city, template, price?, capital? }   the Model Builder
 *
 * No tools, no loops, no memory: each call is one prompt in, one validated answer out. See docs/features/agents.md.
 */
import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { completeJSON } from '../../lib/llm.js'
import { supabaseAdmin } from '../../lib/supabase.js'
import { requireAuth } from '../../middleware/auth.js'
import { AgentError, cleanContext, num, str } from './validate.js'
import { PROMPT_VERSION, ROLES, ANALYSTS } from './roles.js'
import { TEMPLATES, benchmarkFor } from './benchmarks.js'
import { publicError, runAgent, runBuilder, runCouncil } from './runner.js'

const router = Router()
router.use(rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many requests. Wait a minute and try again.' } }))

const complete = (opts) => completeJSON(opts)

/** One row per agent call in ai_logs, like /api/ai does. A failed insert never affects the response. */
const audit = (req) => (m) =>
  supabaseAdmin?.from('ai_logs')
    .insert({ user_id: req.user?.id ?? null, task: `agent:${m.agent}`, provider: m.provider, model: m.model, latency_ms: m.ms })
    .then(() => {}, () => {})

const fail = (res, e) => {
  if (!(e instanceof AgentError)) console.error('[agents]', e.message)
  res.status(e.status || 502).json({ error: publicError(e) })
}

router.get('/roles', (_req, res) =>
  res.json({
    prompt_version: PROMPT_VERSION,
    pipeline: 'executioner, microscope, forge and pricing run in parallel; the judge then reads their answers; the verdict is capped by engine_verdict',
    agents: Object.values(ROLES).map(({ id, name, job, task, system }) => ({ id, name, job, task, system })),
  })
)

router.post('/council', requireAuth, async (req, res) => {
  try {
    const ctx = cleanContext(req.body)
    res.json({ data: await runCouncil(ctx, { complete, log: audit(req) }) })
  } catch (e) { fail(res, e) }
})

router.post('/run/:agent', requireAuth, async (req, res) => {
  try {
    const id = req.params.agent
    if (![...ANALYSTS, 'judge'].includes(id)) throw new AgentError(`Unknown agent "${id}". Use ${[...ANALYSTS, 'judge'].join(', ')}, or POST /build.`, 404)
    const ctx = cleanContext(req.body)
    const { out, meta } = await runAgent(id, ctx, { complete })
    audit(req)(meta)
    res.json({ data: out, meta })
  } catch (e) { fail(res, e) }
})

router.post('/build', requireAuth, async (req, res) => {
  try {
    const b = req.body
    const idea = str(b?.idea, 1500)
    if (idea.length < 20) throw new AgentError('Describe the idea in at least 20 characters.', 400)
    const template = TEMPLATES.includes(b?.template) ? b.template : null
    if (!template) throw new AgentError(`template must be one of ${TEMPLATES.join(', ')}.`, 400)
    const pos = (v) => { const n = num(v); return n !== null && n > 0 && n <= 1e10 ? n : undefined }
    const request = { idea, city: str(b?.city, 80) || 'India', template, price: pos(b?.price), capital: pos(b?.capital), benchmarks: benchmarkFor(template) }
    const { out, meta } = await runBuilder(request, { complete })
    audit(req)(meta)
    res.json({ data: out, meta })
  } catch (e) { fail(res, e) }
})

export default { id: 'agents', router, tables: [] }
