/*
 * The /api/model contract in Zod: one request schema and one response schema per endpoint.
 * docs/features/model.md shows an example of each, generated from these routes with the Chennai cloud kitchen fixture.
 *
 *   request   -> validated() parses req.body; a failure is a 400 with the first problem in plain words.
 *               Context requests are then rebuilt field by field by cleanContext(), so hostile fields never reach a prompt.
 *   response  -> validated() parses the `data` it is about to send; only declared fields leave the server.
 *
 * Every response has `mode`: "ai" when a model answered, "fallback" when the answer was built without AI
 * (no key, or the AI gave nothing usable). A fallback carries a `note` saying why.
 */
import { z } from 'zod'
import { Assumption, ASSUMPTION_KEYS, Competitor } from './businessModel.js'
import { buildRequest } from './schemas.js'
import { AgentError, cleanContext, normTemplate } from './validate.js'

// ── shared pieces ──────────────────────────────────────────────────────────────────────────────────
const Num = z.number().refine(Number.isFinite, 'must be a finite number')
const NumIn = z.union([z.number(), z.string()]) // cleanContext accepts numeric strings, as the client may send them
const Mode = z.enum(['ai', 'fallback'])
const Note = z.string().optional()
/** Where an answer came from (demo-cache.js). Optional, so older callers and stored answers still parse. */
const Provenance = z.object({
  source: z.enum(['live_ai', 'demo_cache', 'rule_based_fallback']),
  cached: z.boolean(),
  scenario: z.string().optional(),
  generatedAt: z.string().optional(),
}).optional()

/** The client's aiContext(venture, results) plus the engine's verdict. Shape only; cleanContext() does the rest. */
export const ContextIn = z.object({
  idea: z.object({ name: z.string().optional(), city: z.string().optional(), type: z.string().optional(), pitch: z.string().optional(), unit: z.string().optional() }),
  decisions: z.record(z.string(), z.unknown()).optional(),
  assumptions: z.array(z.object({ key: z.string(), label: z.string().optional(), unit: z.string().optional(), low: NumIn, likely: NumIn, high: NumIn, source: z.string().optional() })).min(1).max(40),
  results: z.record(z.string(), z.unknown()),
  competitors: z.array(z.unknown()).optional(),
  strategies: z.array(z.unknown()).optional(),
  failure_causes: z.unknown().optional(),
  outcome_class: z.string().optional(),
  engine_verdict: z.string().optional(),
})

/** Client business types (client/src/lib/sim/templates.js `kind`) -> template ids, for callers that send no template. */
const TYPE_TO_TEMPLATE = { 'local b2c': 'kitchen', 'd2c product': 'd2c', 'simple saas': 'saas', 'b2b saas': 'saas' }
export const templateFrom = (template, ctx) => {
  const t = normTemplate(template ?? '') ?? TYPE_TO_TEMPLATE[ctx.idea.type.toLowerCase()]
  if (!t) throw new AgentError('template must be one of kitchen, d2c, saas (or local_b2c, b2b_saas).', 400)
  return t
}

/** `{ context }`, or `{ input }` as the Council screen sends it today. */
const withContext = (extra) =>
  z.object({ context: ContextIn.optional(), input: ContextIn.optional(), ...extra })
    .refine((b) => b.context || b.input, { message: 'Send { "context": <aiContext(venture, results)> }.', path: ['context'] })

// ── requests ───────────────────────────────────────────────────────────────────────────────────────
export const BuildIn = buildRequest.transform((b) => ({ ...b, template: templateFrom(b.template, { idea: { type: '' } }) }))

export const CouncilIn = withContext({ template: z.string().optional() })
  .transform((b) => { const ctx = cleanContext(b); return { ctx, template: templateFrom(b.template, ctx) } })

export const PanelIn = withContext({
  template: z.string().optional(),
  profiles: z.array(z.object({ id: z.string().min(1).max(60), weight: Num.positive() })).max(12).optional(),
}).transform((b) => { const ctx = cleanContext(b); return { ctx, template: templateFrom(b.template, ctx), profiles: b.profiles } })

export const ExperimentsIn = withContext({ targets: z.array(z.string().max(40)).max(10).optional() })
  .transform((b) => ({ ctx: cleanContext(b), targets: b.targets }))

export const CommitteeIn = withContext({
  council: z.record(z.string(), z.unknown()).optional(),
  panel: z.record(z.string(), z.unknown()).optional(),
  council_providers: z.array(z.string().max(80)).max(8).optional(), // "provider" or "provider:model", from /council's agents[]
}).transform((b) => ({ ctx: cleanContext(b), council: b.council ?? null, panel: b.panel ?? null, councilProviders: b.council_providers ?? [] }))

// ── responses ──────────────────────────────────────────────────────────────────────────────────────
const Key = z.enum(ASSUMPTION_KEYS).or(z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,40}$/))
/** Every AI analyst casts a vote the decision engine weighs (decide.js); answers built without AI have none. */
const Vote = z.object({
  stance: z.enum(['Pass', 'Test first', 'Invest']),
  confidence: z.enum(['Low', 'Medium', 'High']),
  reasons: z.array(z.string()),
  receipts: z.array(z.object({ claim: z.string(), figure: z.string() })),
})
const Card = { verdict: z.string(), finding: z.string(), vote: Vote.optional(), source: z.enum(['ai_guess', 'figures', 'rule']) }
const AgentStatus = z.enum(['ok', 'fallback', 'skipped'])

export const BuildOut = z.object({
  name: z.string(),
  oneLiner: z.string(),
  unit: z.enum(['order', 'customer', 'subscriber']),
  assumptions: z.array(Assumption).min(1),
  missing: z.array(z.enum(ASSUMPTION_KEYS)),
  capital: z.object({ founderCash: Num.positive(), source: z.literal('your_input') }).nullable(),
  marketing: z.object({ monthlySpend: Num.nonnegative(), source: z.literal('your_input') }).nullable(),
  competitors: z.array(Competitor),
  caveats: z.array(z.string()),
  // what the founder wrote, each checked word for word against the idea (stated.js), and up to two questions for the rest
  stated: z.array(z.object({ key: z.string(), value: Num, quote: z.string(), converted: z.string().optional() })).default([]),
  questions: z.array(z.object({ key: z.string(), ask: z.string(), unit: z.string() })).default([]),
  status: z.enum(['ok', 'fallback']), // the v2 brief's name; `mode` is the same fact, named alike on every route
  mode: Mode,
  note: Note,
})

const Executioner = z.object({
  riskiestAssumption: Key, killTest: z.string(), killLine: z.string(),
  flaws: z.array(z.object({ flaw: z.string(), kind: z.enum(['fixable', 'fatal']), fix: z.string() })).optional(),
  ...Card,
})
const Customer = z.object({ profiles: z.array(z.object({ id: z.string(), weight: Num, job: z.string(), alternative: z.string(), trigger: z.string() })).min(1), ...Card })
const Positioning = z.object({
  realAlternative: z.string().nullable(),
  bindingConstraint: z.string().optional(),
  adjacentSurfaces: z.array(z.object({ surface: z.string(), why: z.string(), evidenceNeeded: z.string(), source: z.literal('ai_guess') })).optional(),
  competitors: z.array(z.object({ name: z.string(), price: Num.nullable(), weakness: z.string(), source: z.enum(['ai_guess', 'sheet']), confirm: z.literal(true) })),
  ...Card,
})
const Pricing = z.object({ penetration: Num, value: Num, premium: Num, attacks: z.array(z.string()), ...Card })

/** What client/src/features/council/Council.jsx reads today: analysts keyed executioner | microscope | forge | pricing. */
const LegacyAnalyst = z.object({
  role: z.string(), headline: z.string(), answer: z.string(), points: z.array(z.string()),
  assumption: z.string().optional(), killTest: z.string().optional(), killLine: z.string().optional(),
  job: z.string().optional(), alternative: z.string().optional(), trigger: z.string().optional(),
  competitors: z.array(z.object({ name: z.string(), note: z.string(), price: Num.nullable(), source: z.string() })).optional(),
  provider: z.string().nullable(), model: z.string().nullable(),
})

export const CouncilOut = z.object({
  mode: Mode,
  note: Note,
  provenance: Provenance,
  council: z.object({
    executioner: Executioner.optional(), customer: Customer.optional(), positioning: Positioning.optional(), pricing: Pricing.optional(),
    status: z.object({ executioner: AgentStatus, customer: AgentStatus, positioning: AgentStatus, pricing: AgentStatus }),
  }),
  competitors: Positioning.shape.competitors,
  cards: z.array(z.object({ id: z.string(), name: z.string(), status: AgentStatus, verdict: z.string().optional(), finding: z.string().optional(), tag: z.string().optional(), note: z.string().optional() })).length(4),
  agents: z.array(z.object({
    agent: z.string(), ok: z.boolean(), error: z.string().optional(),
    prompt_version: z.string().optional(), provider: z.string().nullable().optional(), model: z.string().nullable().optional(),
    ms: Num.nullable().optional(), retried: z.boolean().optional(), warnings: z.array(z.string()).optional(),
  })),
  complete: z.boolean(),
  // legacy view for the Council screen (see LegacyAnalyst)
  analysts: z.object({ executioner: LegacyAnalyst.optional(), microscope: LegacyAnalyst.optional(), forge: LegacyAnalyst.optional(), pricing: LegacyAnalyst.optional() }),
  status: z.object({ executioner: AgentStatus, microscope: AgentStatus, forge: AgentStatus, pricing: AgentStatus, judge: z.literal('not_run') }),
  notes: z.record(z.string(), z.string()),
  judge: z.null(),
})

const PanelSkipped = z.object({ status: z.literal('skipped'), note: z.string(), label: z.string(), mode: Mode, provenance: Provenance })
const PanelOk = z.object({
  status: z.literal('ok'), label: z.string(), mode: Mode,
  seats: Num, valid: Num, dropped: Num, founderPriceInr: Num,
  low: Num, optimal: Num, high: Num, indifference: Num.nullable(), priceInsideRange: z.boolean(),
  buyRate: Num, trialShare: Num, discount: Num,
  demandMultipliers: z.array(z.object({ price: Num, multiplier: Num })),
  byProfile: z.array(z.object({ profile_id: z.string(), name: z.string(), seats: Num, valid: Num, buyRate: Num, typicalAcceptableInr: Num, topObjection: z.string() })),
  quotes: z.array(z.object({ who: z.string(), text: z.string() })),
  source: z.literal('ai_guess'),
  provenance: Provenance,
})
export const PanelOut = z.discriminatedUnion('status', [PanelOk, PanelSkipped])

export const ExperimentsOut = z.object({
  targets: z.array(Key),
  experiments: z.array(z.object({ assumption: Key, test: z.string(), durationDays: Num, costInr: Num, passIf: z.string(), source: z.enum(['ai_guess', 'library']) })),
  mode: Mode,
  note: Note,
})

const Verdict = z.enum(['Invest', 'Test first', 'Pass'])
export const CommitteeOut = z.object({
  verdict: Verdict,
  model_verdict: Verdict.nullable(),
  max_verdict: Verdict,
  capped: z.boolean(),
  memo: z.string(),
  receipts: z.array(z.object({ claim: z.string(), figure: z.string() })),
  disagreements: z.array(z.object({ council: z.string(), simulation: z.string() })),
  riskiest_vs_tornado: z.string(),
  flattering_number: z.object({ what: z.string(), why: z.string() }).nullable(),
  question_you_cant_answer: z.string(),
  conditions: z.array(z.string()),
  judge: z.object({ provider: z.string().nullable(), model: z.string().nullable() }).nullable(),
  sameFamilyAsCouncil: z.boolean(),
  // Whether the judge is a different, KNOWN model family from the council (model-metadata.js). Every route sets it;
  // optional only so answers saved before it existed still validate. flagged = !independent.
  judgeIndependence: z.object({
    councilProvider: z.string().nullable(),
    judgeProvider: z.string().nullable(),
    councilFamily: z.string().nullable(),
    judgeFamily: z.string().nullable(),
    independent: z.boolean(),
    flagged: z.boolean(),
    reason: z.string(),
    basis: z.enum(['this_request', 'configured_route', 'saved_answer', 'no_judge']),
  }).optional(),
  notes: z.array(z.string()),
  mode: Mode,
  note: Note,
  provenance: Provenance,
})
