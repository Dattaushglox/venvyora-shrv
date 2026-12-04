/*
 * Venvyora model agents (v2 plan, stream B) — mounted at /api/model.
 *
 *   GET  /meta          the agents, the model route each uses and their exact system prompts
 *   POST /build         F1   { idea, city, template, price?, capital?, marketing?, team? }
 *   POST /council       F2   { context, template }                    four analysts in parallel
 *   POST /panel         F8   { context, template, profiles? }         20 synthetic buyers, two-step interviews
 *   POST /experiments   F9   { context, targets? }                     three cheap tests for the riskiest assumptions
 *   POST /committee     F10  { context, council?, panel?, council_providers? }   verdict capped by context.outcome_class
 *   POST /confidence    { context, council?, panel?, committee? }   confidence report in words and facts, no score; pure code, no AI call
 *
 * Every AI route works without a key: if the AI is missing or unusable, the route answers 200 in the same shape with
 * status "fallback" and a note (see fallbacks.js). A bad request is still a 400. Successful AI answers carry status "ok".
 *
 * `context` is the client's aiContext(venture, results) plus outcome_class (Fragile | Unproven | Viable | Resilient).
 * No tools, no loops, no memory: each agent is one prompt in, one validated answer out. See docs/features/model.md.
 */
import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { completeJSON } from '../../lib/llm.js'
import { supabaseAdmin } from '../../lib/supabase.js'
import { requireAuth } from '../../middleware/auth.js'
import { AgentError, cleanContext, deepClean, founderPrice, normTemplate, num, str } from './validate.js'
import { buildRequest } from './schemas.js'
import { COUNCIL, builder, committee, experiments, rankTargets } from './agents.js'
import { callAgent, publicError, PROMPT_VERSION } from './run.js'
import { runCouncil } from './council.js'
import { runPanel } from './panel.js'
import { sameFamily } from './committee.js'
import { confidenceReport } from './confidence.js'
import { buildFallback, committeeFallback, councilFallback, experimentsFallback, fallbackNote } from './fallbacks.js'

const router = Router()
router.use(rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many requests. Wait a minute and try again.' } }))

const complete = (opts) => completeJSON(opts)

/** One row per agent call in ai_logs, like /api/ai does. A failed insert never affects the response. */
const audit = (req) => (m) =>
  supabaseAdmin?.from('ai_logs')
    .insert({ user_id: req.user?.id ?? null, task: `agent:${m.agent}`, provider: m.provider, model: m.model, latency_ms: m.ms })
    .then(() => {}, () => {})

const fail = (res, e) => {
  if (!(e instanceof AgentError)) console.error('[model]', e.message)
  res.status(e.status || 502).json({ error: publicError(e) })
}

/** Logs why the AI path failed (server side only) and returns the note the founder sees. */
const fellBack = (task, e) => {
  console.warn(`[model] ${task}: using the non-AI fallback.`, e?.message)
  return fallbackNote(task)
}
const isBadRequest = (e) => e instanceof AgentError && e.status === 400

const templateOf = (body) => {
  const t = normTemplate(str(body?.template, 20))
  if (!t) throw new AgentError('template must be one of kitchen, d2c, saas (or local_b2c, b2b_saas).', 400)
  return t
}

router.get('/meta', (_req, res) =>
  res.json({
    prompt_version: PROMPT_VERSION,
    pipeline: 'build -> (council: four analysts in parallel) -> panel -> simulation -> experiments -> committee. The committee verdict is capped by the engine outcome class.',
    agents: [builder, ...COUNCIL, experiments, committee].map(({ id, name, task, system }) => ({ id, name, route: task, system })),
  })
)

router.post('/build', requireAuth, async (req, res) => {
  let request
  try {
    const parsed = buildRequest.safeParse(req.body)
    if (!parsed.success) throw new AgentError(parsed.error.issues[0].message, 400)
    request = { ...parsed.data, template: templateOf(req.body) }
  } catch (e) { return fail(res, e) }
  try {
    const { out, meta } = await callAgent(builder, request, { complete })
    audit(req)(meta)
    res.json({ data: { ...out, status: 'ok' }, meta })
  } catch (e) {
    if (isBadRequest(e)) return fail(res, e)
    res.json({ data: buildFallback(request, fellBack(builder.task, e)), meta: { agent: builder.id, fallback: true } })
  }
})

router.post('/council', requireAuth, async (req, res) => {
  let ctx, template
  try {
    ctx = cleanContext(req.body)
    template = templateOf(req.body)
  } catch (e) { return fail(res, e) }
  try {
    res.json({ data: { ...(await runCouncil(ctx, template, { complete, log: audit(req) })), status: 'ok' } })
  } catch (e) {
    if (isBadRequest(e)) return fail(res, e)
    res.json({ data: councilFallback(ctx, fellBack('council', e)) })
  }
})

router.post('/panel', requireAuth, async (req, res) => {
  try {
    const ctx = cleanContext(req.body)
    const template = templateOf(req.body)
    const profiles = Array.isArray(req.body.profiles)
      ? req.body.profiles.slice(0, 12).map((p) => ({ id: str(p?.id, 60), weight: num(p?.weight) })).filter((p) => p.id && p.weight > 0)
      : undefined
    res.json({ data: await runPanel(ctx, founderPrice(ctx), { template, complete, profiles }) })
  } catch (e) { fail(res, e) }
})

router.post('/experiments', requireAuth, async (req, res) => {
  let ctx, targets
  try {
    ctx = cleanContext(req.body)
    const keys = ctx.assumptions.map((a) => a.key)
    const asked = Array.isArray(req.body.targets) ? req.body.targets.map((k) => str(k, 40)).filter((k) => keys.includes(k)).slice(0, 3) : []
    targets = asked.length ? asked : rankTargets(ctx)
  } catch (e) { return fail(res, e) }
  try {
    const { out, meta } = await callAgent(experiments, { ...ctx, targets }, { complete })
    audit(req)(meta)
    res.json({ data: { targets, experiments: out, status: 'ok' }, meta })
  } catch (e) {
    if (isBadRequest(e)) return fail(res, e)
    res.json({ data: experimentsFallback(targets, fellBack(experiments.task, e)), meta: { agent: experiments.id, fallback: true } })
  }
})

router.post('/committee', requireAuth, async (req, res) => {
  let withBlocks
  try {
    const ctx = cleanContext(req.body)
    withBlocks = { ...ctx, council: req.body.council ? deepClean(req.body.council, 4) : null, panel: req.body.panel ? deepClean(req.body.panel, 3) : null }
  } catch (e) { return fail(res, e) }
  try {
    const { out, meta } = await callAgent(committee, withBlocks, { complete })
    audit(req)(meta)
    const family = Array.isArray(req.body.council_providers) && req.body.council_providers.some((p) => sameFamily(str(p, 30), meta.provider))
    res.json({
      data: { ...out, judge: { provider: meta.provider, model: meta.model }, sameFamilyAsCouncil: family, notes: family ? ['Judged by the same model provider as the council. Add a second provider key so the judge is a different family.'] : [], status: 'ok' },
      meta,
    })
  } catch (e) {
    if (isBadRequest(e)) return fail(res, e)
    res.json({ data: committeeFallback(withBlocks, fellBack(committee.task, e)), meta: { agent: committee.id, fallback: true } })
  }
})

router.post('/confidence', requireAuth, (req, res) => {
  try {
    const ctx = cleanContext(req.body)
    const block = (v, depth) => (v && typeof v === 'object' ? deepClean(v, depth) : null)
    res.json({ data: confidenceReport(ctx, { council: block(req.body.council, 4), panel: block(req.body.panel, 3), committee: block(req.body.committee, 4) }) })
  } catch (e) { fail(res, e) }
})

export default { id: 'model', router, tables: [] }
