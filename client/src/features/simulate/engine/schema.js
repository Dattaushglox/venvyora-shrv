/*
 * The BusinessModel contract (v2 plan, pages 10 to 11). The engine reads it, the AI writes it, the screens show it.
 * Plain JavaScript + Zod: no React, so it runs in a Web Worker and in Node tests.
 *
 * Units: an assumption with unit "%" is written as a percent (24 means 24%); unit "rate" is a fraction (0.04 means 4%).
 * The engine converts "%" to a fraction itself (see economics.js valuesOf).
 *
 * Plan wording -> assumption keys (the plan lists descriptions, not key names):
 *   order value / price per month -> aov            food or service cost % -> foodCostPct      aggregator commission -> commission
 *   gross margin -> grossMargin                     return-to-origin % -> rtoPct               payment fees -> paymentFeePct
 *   shipping -> shippingPerOrder                    hosting cost -> hostingCost                sales cycle -> salesCycle (months)
 *   repeat rate -> ordersPerCustomer (purchases per active customer per month)                 trial-to-paid, visitor-to-order -> conversion
 *   rent, staff -> rent, staff (or fixedCosts)      CAC -> marketing.costPerVisitor / conversion
 *   orders/day ramp -> the Bass curve (optional model.bass {p, q}); capacity -> the top-level capacity block
 */
import { z } from 'zod'

export const SOURCES = ['evidence', 'your_input', 'benchmark', 'ai_guess']
export const TEMPLATES = ['local_b2c', 'd2c', 'b2b_saas']
export const SCENARIO_IDS = ['downturn', 'base', 'boom']
export const SHOCK_IDS = ['priceWar', 'supplyCost', 'fundingDelay', 'adCosts', 'commissionRise', 'slump', 'festive']

/** Assumptions every model of a template must carry. Capacity is a top-level block and is checked separately. */
export const REQUIRED_KEYS = {
  local_b2c: ['aov', 'foodCostPct', 'commission', 'rent', 'staff', 'ordersPerCustomer', 'conversion', 'churn', 'reachableMarket'],
  d2c: ['aov', 'grossMargin', 'shippingPerOrder', 'paymentFeePct', 'rtoPct', 'ordersPerCustomer', 'conversion', 'churn', 'reachableMarket', 'fixedCosts'],
  b2b_saas: ['aov', 'conversion', 'churn', 'hostingCost', 'salesCycle', 'reachableMarket', 'fixedCosts'],
}

const Source = z.enum(SOURCES)
const Key = z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,40}$/)

export const Assumption = z
  .object({
    key: Key,
    label: z.string().min(1),
    unit: z.string(),
    low: z.number(),
    likely: z.number(),
    high: z.number(),
    source: Source,
    ref: z.string().optional(),
    why: z.string().optional(),
    prior: z.object({ alpha: z.number().positive(), beta: z.number().positive() }).optional(),
  })
  .refine((a) => a.low <= a.likely && a.likely <= a.high, { message: 'low must be <= likely and likely <= high' })
  // every business quantity here (prices, costs, rates, market sizes) is zero or more; a negative cost would print money
  .refine((a) => a.low >= 0, { message: 'values cannot be negative' })
  .refine((a) => a.unit !== '%' || a.high <= 100, { message: 'a percentage cannot exceed 100' })
  .refine((a) => a.unit !== 'rate' || a.high <= 1, { message: 'a rate is a fraction and cannot exceed 1' })

const Competitor = z.object({ name: z.string(), price: z.number().positive().optional(), weakness: z.string().optional(), source: Source.optional() })

export const Panel = z.object({
  status: z.enum(['ok', 'skipped']).optional(),
  low: z.number().optional(),
  optimal: z.number().optional(),
  high: z.number().optional(),
  trialShare: z.number().min(0).max(1).optional(),
  demandMultipliers: z.array(z.object({ price: z.number(), multiplier: z.number() })).optional(),
})

export const BusinessModel = z
  .object({
    id: z.string().min(1),
    template: z.enum(TEMPLATES),
    name: z.string().min(1),
    city: z.string(),
    cityTier: z.number().int().min(1).max(3),
    currency: z.string(),
    horizonMonths: z.number().int().min(6).max(60),
    capital: z.object({
      founderCash: z.number().min(0),
      funding: z.array(z.object({ amount: z.number().min(0), month: z.number().int().min(0).max(60) })),
    }),
    marketing: z.object({ monthlySpend: z.number().min(0), costPerVisitor: z.number().positive(), source: Source, refSpend: z.number().positive().optional() }),
    assumptions: z.array(Assumption).min(1),
    capacity: z.object({ unitsPerDay: z.number().positive().nullable(), source: Source }),
    competitors: z.array(Competitor).default([]),
    council: z.any().optional(),
    panel: Panel.optional(),
    shocks: z.array(z.enum(SHOCK_IDS)).default([]),
    scenario: z.enum(SCENARIO_IDS).default('base'),
    experiments: z.array(z.object({ assumption: Key, n: z.number().int().positive(), k: z.number().int().min(0) })).default([]),
    strategies: z.array(z.any()).default([]),
    committee: z.any().optional(),
    bass: z.object({ p: z.number().positive(), q: z.number().min(0), replenish: z.boolean().optional() }).optional(), // innovators and imitators; defaults p = 0.03, q = 0.38; replenish lets churned customers rejoin the pool
    paymentLag: z.number().int().min(0).max(6).optional(), // months between a sale and its cash
    elasticity: z.number().min(0).max(6).optional(), // price sensitivity when no panel exists; default 1.5
  })
  .superRefine((m, ctx) => {
    const keys = new Set()
    for (const a of m.assumptions) {
      if (keys.has(a.key)) ctx.addIssue({ code: 'custom', message: `duplicate assumption key "${a.key}"`, path: ['assumptions'] })
      keys.add(a.key)
    }
    for (const k of REQUIRED_KEYS[m.template]) {
      if (!keys.has(k)) ctx.addIssue({ code: 'custom', message: `missing required assumption "${k}" for template ${m.template}`, path: ['assumptions'] })
    }
    for (const e of m.experiments) {
      const a = m.assumptions.find((x) => x.key === e.assumption)
      if (!a) ctx.addIssue({ code: 'custom', message: `experiment refers to unknown assumption "${e.assumption}"`, path: ['experiments'] })
      else if (!isRateType(a)) ctx.addIssue({ code: 'custom', message: `experiment "${e.assumption}" is not a rate (only unit "rate" can be updated from trials)`, path: ['experiments'] })
      if (e.k > e.n) ctx.addIssue({ code: 'custom', message: 'experiment successes k cannot exceed trials n', path: ['experiments'] })
    }
  })

/** Rate-type assumptions (conversion, churn, ...) are fractions in [0, 1] and can learn from experiments. */
export const isRateType = (a) => a.unit === 'rate' && a.low >= 0 && a.high <= 1
