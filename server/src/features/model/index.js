/*
 * Venvyora model agents (v2 plan, stream B) — mounted at /api/model.
 *
 *   GET  /meta          the agents, the model route each uses and their exact system prompts
 *   POST /build         F1   { idea, city, template, price?, capital?, marketing?, team? }
 *   POST /council       F2   { context, template }                    four analysts in parallel
 *   POST /panel         F8   { context, template, profiles? }         20 synthetic buyers, two-step interviews
 *   POST /experiments   F9   { context, targets? }                     three cheap tests for the riskiest assumptions
 *   POST /committee     F10  { context, council?, panel?, council_providers? }   verdict capped by context.outcome_class
 *   POST /decide        { context, council?, panel?, committee? }   final decision engine: weighs the agents' votes, applies hard rules, writes the prediction report (pure code)
 *   POST /predict       { context, template }                       runs council, panel and committee best-effort, then decides: one call, one prediction report
 *   POST /confidence    { context, council?, panel?, committee? }   confidence report in words and facts, no score; pure code, no AI call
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
import { decide } from './decide.js'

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
  try {
    const parsed = buildRequest.safeParse(req.body)
    if (!parsed.success) throw new AgentError(parsed.error.issues[0].message, 400)
    const request = { ...parsed.data, template: templateOf(req.body) }
    const { out, meta } = await callAgent(builder, request, { complete })
    audit(req)(meta)
    res.json({ data: out, meta })
  } catch (e) { fail(res, e) }
})

router.post('/council', requireAuth, async (req, res) => {
  try {
    const ctx = cleanContext(req.body)
    res.json({ data: await runCouncil(ctx, templateOf(req.body), { complete, log: audit(req) }) })
  } catch (e) { fail(res, e) }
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
  try {
    const ctx = cleanContext(req.body)
    const keys = ctx.assumptions.map((a) => a.key)
    const asked = Array.isArray(req.body.targets) ? req.body.targets.map((k) => str(k, 40)).filter((k) => keys.includes(k)).slice(0, 3) : []
    const targets = asked.length ? asked : rankTargets(ctx)
    const { out, meta } = await callAgent(experiments, { ...ctx, targets }, { complete })
    audit(req)(meta)
    res.json({ data: { targets, experiments: out }, meta })
  } catch (e) { fail(res, e) }
})

router.post('/committee', requireAuth, async (req, res) => {
  try {
    const ctx = cleanContext(req.body)
    const withBlocks = { ...ctx, council: req.body.council ? deepClean(req.body.council, 4) : null, panel: req.body.panel ? deepClean(req.body.panel, 3) : null }
    const { out, meta } = await callAgent(committee, withBlocks, { complete })
    audit(req)(meta)
    const family = Array.isArray(req.body.council_providers) && req.body.council_providers.some((p) => sameFamily(str(p, 30), meta.provider))
    res.json({
      data: { ...out, judge: { provider: meta.provider, model: meta.model }, sameFamilyAsCouncil: family, notes: family ? ['Judged by the same model provider as the council. Add a second provider key so the judge is a different family.'] : [] },
      meta,
    })
  } catch (e) { fail(res, e) }
})

const block = (v, depth) => (v && typeof v === 'object' ? deepClean(v, depth) : null)
const extrasOf = (b) => ({ council: block(b.council, 6), panel: block(b.panel, 4), committee: block(b.committee, 5) })

router.post('/confidence', requireAuth, (req, res) => {
  try {
    res.json({ data: confidenceReport(cleanContext(req.body), extrasOf(req.body)) })
  } catch (e) { fail(res, e) }
})

router.post('/decide', requireAuth, (req, res) => {
  try {
    res.json({ data: decide(cleanContext(req.body), extrasOf(req.body)) })
  } catch (e) { fail(res, e) }
})

/** One call: council, panel and committee run best-effort (a failure is reported, never fatal), then the engine decides. */
router.post('/predict', requireAuth, async (req, res) => {
  try {
    const ctx = cleanContext(req.body)
    const template = templateOf(req.body)
    const notes = []
    let council = null, panel = null, committeeOut = null, councilRun = null
    try { councilRun = await runCouncil(ctx, template, { complete, log: audit(req) }); council = councilRun.council } catch (e) { notes.push(`Council unavailable: ${publicError(e)}`) }
    try { panel = await runPanel(ctx, founderPrice(ctx), { template, complete }) } catch (e) { notes.push(`Panel unavailable: ${publicError(e)}`) }
    try {
      const r = await callAgent(committee, { ...ctx, council, panel }, { complete })
      audit(req)(r.meta)
      committeeOut = r.out
    } catch (e) { notes.push(`Committee unavailable: ${publicError(e)}`) }
    // the screens need the agents' own outputs as well as the decision, so they come back too
    res.json({ data: { report: decide(ctx, { council, panel, committee: committeeOut }), council, competitors: councilRun?.competitors ?? [], cards: councilRun?.cards ?? [], panel, committee: committeeOut, notes } })
  } catch (e) { fail(res, e) }
})

export default { id: 'model', router, tables: [] }
