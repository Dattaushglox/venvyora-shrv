/*
 * Venvyora model feature (v2 plan, Stream B). Mounted at /api/model by server/src/index.js.
 * Contract, with an example of every request and response: docs/features/model.md. Schemas: contract.js.
 *
 *   POST /build         F1   { idea, template, city?, price?, capital?, marketing?, team? }      -> assumption sheet
 *   POST /council       F2   { context, template? }                                             -> four analysts in parallel
 *   POST /panel         F8   { context, template?, profiles? }                                  -> synthetic buyers, Van Westendorp
 *   POST /experiments   F9   { context, targets? }                                              -> three cheap tests
 *   POST /committee     F10  { context, council?, panel?, council_providers? }                  -> verdict capped by the engine
 *   POST /confidence         { context, council?, panel?, committee? }    confidence report in words; pure code, no AI
 *   GET  /meta               the agents, their model routes and their exact system prompts
 *
 * `context` is the client's aiContext(venture, results) plus engine_verdict or outcome_class (`input` is accepted too).
 * Every AI route works without a key: on a missing or unusable AI it answers 200, same shape, mode "fallback", with a note.
 * Auth: requireAuth (in demo mode, with no Supabase env, it lets requests through as the demo user).
 * Rate: core's /api/ai limiter does not cover /api/model, so this router has its own (30 a minute per client).
 */
import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { completeJSON } from '../../lib/llm.js'
import { supabaseAdmin } from '../../lib/supabase.js'
import { requireAuth } from '../../middleware/auth.js'
import { AgentError, cleanContext, deepClean, founderPrice, str } from './validate.js'
import { COUNCIL, builder, committee, experiments, rankTargets } from './agents.js'
import { callAgent, publicError, PROMPT_VERSION } from './run.js'
import { legacyView, runCouncil } from './council.js'
import { runPanel } from './panel.js'
import { sameFamily } from './committee.js'
import { confidenceReport } from './confidence.js'
import { buildFallback, committeeFallback, councilFallback, experimentsFallback, fallbackNote } from './fallbacks.js'
import { BuildIn, BuildOut, CommitteeIn, CommitteeOut, CouncilIn, CouncilOut, ExperimentsIn, ExperimentsOut, PanelIn, PanelOut } from './contract.js'
import { validated } from './http.js'

/** One row per agent call in ai_logs, like /api/ai does. A failed insert never affects the response. */
const auditToSupabase = (req) => (m) =>
  supabaseAdmin?.from('ai_logs')
    .insert({ user_id: req.user?.id ?? null, task: `agent:${m.agent}`, provider: m.provider, model: m.model, latency_ms: m.ms })
    .then(() => {}, () => {})

/** Logs why the AI path failed (server side only) and returns the note the founder sees. */
const fellBack = (task, e) => {
  console.warn(`[model] ${task}: using the non-AI fallback.`, e?.message)
  return fallbackNote(task)
}
/** A bad request is never hidden behind a fallback. */
const rethrowBadRequest = (e) => { if (e instanceof AgentError && e.status === 400) throw e }

/**
 * @param complete  ({ task, system, messages, ... }) => { data, meta }   default: completeJSON from server/src/lib/llm.js
 * @param audit     (req) => (meta) => void                                default: insert into ai_logs when Supabase is set
 */
export function createRouter({ complete = (opts) => completeJSON(opts), audit = auditToSupabase } = {}) {
  const router = Router()
  router.use(rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many requests. Wait a minute and try again.' } }))

  router.get('/meta', (_req, res) =>
    res.json({
      prompt_version: PROMPT_VERSION,
      pipeline: 'build -> (council: four analysts in parallel) -> panel -> simulation -> experiments -> committee. The committee verdict is capped by the engine outcome class.',
      agents: [builder, ...COUNCIL, experiments, committee].map(({ id, name, task, system }) => ({ id, name, route: task, system })),
    })
  )

  // F1 · Model Builder
  router.post('/build', requireAuth, validated({ input: BuildIn, output: BuildOut }, async (request, req) => {
    try {
      const { out, meta } = await callAgent(builder, request, { complete })
      audit(req)(meta)
      return { data: { ...out, status: 'ok', mode: 'ai' }, meta }
    } catch (e) {
      rethrowBadRequest(e)
      return { data: buildFallback(request, fellBack(builder.task, e)), meta: { agent: builder.id, fallback: true } }
    }
  }))

  // F2 · AI Council
  router.post('/council', requireAuth, validated({ input: CouncilIn, output: CouncilOut }, async ({ ctx, template }, req) => {
    try {
      return { data: legacyView({ ...(await runCouncil(ctx, template, { complete, log: audit(req) })), mode: 'ai' }, template) }
    } catch (e) {
      rethrowBadRequest(e)
      return { data: legacyView(councilFallback(ctx, fellBack('council', e)), template) }
    }
  }))

  // F8 · customer panel (already falls back to "skipped" with a reason; it never throws for an AI failure)
  router.post('/panel', requireAuth, validated({ input: PanelIn, output: PanelOut }, async ({ ctx, template, profiles }) => {
    const out = await runPanel(ctx, founderPrice(ctx), { template, complete, profiles })
    return { data: { ...out, mode: out.status === 'ok' ? 'ai' : 'fallback' } }
  }))

  // F9 · experiment ideas
  router.post('/experiments', requireAuth, validated({ input: ExperimentsIn, output: ExperimentsOut }, async ({ ctx, targets: asked = [] }, req) => {
    const keys = ctx.assumptions.map((a) => a.key)
    const picked = asked.map((k) => str(k, 40)).filter((k) => keys.includes(k)).slice(0, 3)
    const targets = picked.length ? picked : rankTargets(ctx)
    try {
      const { out, meta } = await callAgent(experiments, { ...ctx, targets }, { complete })
      audit(req)(meta)
      return { data: { targets, experiments: out, mode: 'ai' }, meta }
    } catch (e) {
      rethrowBadRequest(e)
      return { data: experimentsFallback(targets, fellBack(experiments.task, e)), meta: { agent: experiments.id, fallback: true } }
    }
  }))

  // F10 · investment committee
  router.post('/committee', requireAuth, validated({ input: CommitteeIn, output: CommitteeOut }, async ({ ctx, council, panel, councilProviders }, req) => {
    const withBlocks = { ...ctx, council: council ? deepClean(council, 4) : null, panel: panel ? deepClean(panel, 3) : null }
    try {
      const { out, meta } = await callAgent(committee, withBlocks, { complete })
      audit(req)(meta)
      const family = councilProviders.some((p) => sameFamily(str(p, 80), `${meta.provider}:${meta.model}`))
      const notes = family ? ['Judged by the same model family as the council. Enable Claude on Vertex (vertex-claude) or add another provider so the judge is a different family.'] : []
      return { data: { ...out, judge: { provider: meta.provider, model: meta.model }, sameFamilyAsCouncil: family, notes, mode: 'ai' }, meta }
    } catch (e) {
      rethrowBadRequest(e)
      return { data: committeeFallback(withBlocks, fellBack(committee.task, e)), meta: { agent: committee.id, fallback: true } }
    }
  }))

  // Confidence report: pure code, no AI call, so no fallback is needed.
  router.post('/confidence', requireAuth, (req, res) => {
    try {
      const ctx = cleanContext(req.body)
      const block = (v, depth) => (v && typeof v === 'object' ? deepClean(v, depth) : null)
      res.json({ data: confidenceReport(ctx, { council: block(req.body.council, 4), panel: block(req.body.panel, 3), committee: block(req.body.committee, 4) }) })
    } catch (e) {
      if (!(e instanceof AgentError)) console.error('[model]', e.message)
      res.status(e.status || 500).json({ error: publicError(e) })
    }
  })

  return router
}

export default { id: 'model', router: createRouter(), tables: [] }
