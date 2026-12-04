/*
 * Mirror of the BusinessModel contract as it exists today, in Zod.
 *
 * The v2 plan says Stream A commits client/src/features/simulate/engine/schema.js (a Zod BusinessModel). It does not
 * exist yet, and the server is deployed on its own (render.yaml rootDir: server), so it could not import a client file
 * anyway. What actually runs is the venture object of docs/features/engine.md and the aiContext() summary of
 * client/src/lib/sim/context.js; this file mirrors those two. When schema.js lands, align this file with it.
 *
 * Two vocabularies are live and both are accepted:
 *   source tags      client: user | ai | benchmark | test | sample      plan: your_input | ai_guess | benchmark | evidence | sample
 *   outcome classes  client: Viable | Unproven | Risky | Rethink        plan: Resilient | Viable | Unproven | Fragile
 */
import { z } from 'zod'

/** The assumption keys of client/src/lib/sim/templates.js (CATALOG), with the unit each is measured in. */
export const ASSUMPTION_KEYS = ['price', 'unitCost', 'platformFee', 'ordersPerCustomer', 'cac', 'churn', 'referral', 'marketSize', 'capacity', 'fixedCosts', 'startupCost']
export const UNITS = { price: '₹', unitCost: '₹', platformFee: '%', ordersPerCustomer: '×', cac: '₹', churn: '%', referral: '%', marketSize: '#', capacity: '#', fixedCosts: '₹', startupCost: '₹' }

export const CLIENT_SOURCES = ['user', 'ai', 'benchmark', 'test', 'sample']
export const PLAN_SOURCES = ['your_input', 'ai_guess', 'benchmark', 'evidence', 'sample']
/** Plan tag -> the client tag the screens already render (client/src/lib/sim/templates.js SOURCES). */
export const TO_CLIENT_SOURCE = { your_input: 'user', ai_guess: 'ai', benchmark: 'benchmark', evidence: 'test', sample: 'sample' }

const finite = z.number().refine(Number.isFinite, 'must be a finite number')

/** One row of the assumption sheet as the engine reads it. Rates ('%') are fractions: 0.2 means 20%. */
export const Assumption = z.object({
  key: z.enum(ASSUMPTION_KEYS),
  label: z.string().optional(),
  unit: z.string().optional(),
  low: finite,
  likely: finite,
  high: finite,
  source: z.enum([...new Set([...CLIENT_SOURCES, ...PLAN_SOURCES])]),
  note: z.string().optional(),
  ref: z.string().optional(),
  url: z.string().optional(), // the benchmark's source link
  quote: z.string().optional(), // the founder's own words, for a value they stated
  flag: z.string().optional(),
  clamped: z.literal(true).optional(), // code moved the AI's numbers; `original` keeps them
  original: z.object({ low: finite, likely: finite, high: finite }).optional(),
}).refine((a) => a.low <= a.likely && a.likely <= a.high, 'needs low <= likely <= high')

export const Competitor = z.object({
  name: z.string().min(1),
  note: z.string().optional(),
  price: finite.nullable().optional(),
  weakness: z.string().optional(),
  source: z.string().optional(),
  confirm: z.boolean().optional(),
})

export const CLIENT_VERDICTS = ['Viable', 'Unproven', 'Risky', 'Rethink']
export { OUTCOME_CLASSES } from './validate.js'
