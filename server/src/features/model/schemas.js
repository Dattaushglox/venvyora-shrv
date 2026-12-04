/*
 * Zod schemas for everything the model agents return. An answer that does not match is retried once, then the agent is skipped.
 * Strings are trimmed and bounded rather than rejected, so a long sentence never costs a whole agent.
 */
import { z } from 'zod'
import { num, str } from './validate.js'

const T = (max, min = 1) => z.string().transform((s) => str(s, max)).pipe(z.string().min(min))
const N = z.any().transform(num).pipe(z.number())
const A = (item, max, min = 0) => z.array(item).transform((a) => a.slice(0, max)).pipe(z.array(item).min(min))

// Every analyst casts a structured vote, with receipts, that the decision engine weighs (decide.js).
export const STANCES = ['Pass', 'Test first', 'Invest']
const vote = z.object({
  stance: z.enum(STANCES),
  confidence: z.enum(['Low', 'Medium', 'High']),
  reasons: A(T(200), 3, 1),
  receipts: A(z.object({ claim: T(160), figure: T(160) }), 4),
})
// Each analyst card shows a verdict line and its key finding (v2 plan, F2), plus the vote.
const card = { verdict: T(160), finding: T(260), vote }

export const executionerOut = z.object({
  riskiest_assumption: T(60),
  kill_test: T(240),
  kill_test_cost_inr: N,
  kill_test_days: N,
  kill_line: T(180),
  flaws: A(z.object({ flaw: T(160), kind: z.enum(['fixable', 'fatal']), fix: T(200) }), 3, 1),
  ...card,
})

export const customerOut = z.object({
  profiles: A(z.object({ id: T(60), weight: N, job: T(200), alternative: T(200), trigger: T(200) }), 4, 1),
  ...card,
})

export const positioningOut = z.object({
  real_alternative: T(200),
  binding_constraint: T(260),
  adjacent_surfaces: A(z.object({ surface: T(120), why: T(200), evidence_needed: T(200) }), 2),
  competitors: A(z.object({ name: T(80), price: N, weakness: T(200) }), 5, 1),
  ...card,
})

export const pricingOut = z.object({
  attacks: A(T(240), 3, 1),
  penetration: N,
  value: N,
  premium: N,
  ...card,
})

export const committeeOut = z.object({
  verdict: z.enum(['Invest', 'Test first', 'Pass']),
  memo: T(700),
  receipts: A(z.object({ claim: T(200), figure: T(160) }), 8, 1),
  disagreements: A(z.object({ council: T(200), simulation: T(200) }), 4),
  riskiest_vs_tornado: T(240),
  flattering_number: z.object({ what: T(160), why: T(240) }),
  question_you_cant_answer: T(260),
  conditions: A(T(220), 3),
})

export const experimentsOut = z.object({
  experiments: A(z.object({ assumption: T(60), test: T(240), duration_days: N, cost_inr: N, pass_if: T(200) }), 3, 1),
})

export const buildOut = z.object({
  name: T(120),
  oneLiner: T(300),
  unit: z.string().transform((s) => (['order', 'customer', 'subscriber'].includes(s) ? s : 'order')),
  assumptions: A(z.object({ key: T(40), low: N, likely: N, high: N, note: z.string().transform((s) => str(s, 200)) }), 20, 1),
  competitors: A(z.object({ name: T(80), note: z.string().transform((s) => str(s, 200)) }), 4),
  caveats: A(T(200), 3),
})

// Panel interview, step 1 (no price shown) and step 2 (the founder's price shown).
export const panelStep1 = z.object({ tooCheap: N, cheap: N, expensive: N, tooExpensive: N })
export const panelStep2 = z.object({
  would_buy: z.boolean(),
  first_month_orders: N,
  reason: T(200),
  would_change_mind: T(200),
})

/** Short, data-free description of why a parse failed, safe to send back to the model. */
export const issuesOf = (error) =>
  error.issues.slice(0, 6).map((i) => `${i.path.join('.') || 'reply'}: ${i.message}`).join('; ')

// ── requests ──
export const buildRequest = z.object({
  idea: z.string().transform((s) => str(s, 1500)).pipe(z.string().min(20, 'Describe the idea in at least 20 characters.')),
  city: z.string().optional().transform((s) => str(s ?? '', 80) || 'India'),
  template: z.string(),
  price: z.any().optional().transform((v) => { const n = num(v); return n !== null && n > 0 && n <= 1e10 ? n : undefined }),
  capital: z.any().optional().transform((v) => { const n = num(v); return n !== null && n > 0 && n <= 1e11 ? n : undefined }),
  marketing: z.any().optional().transform((v) => { const n = num(v); return n !== null && n >= 0 && n <= 1e9 ? n : undefined }),
  team: z.any().optional().transform((v) => { const n = num(v); return n !== null && n >= 1 && n <= 10_000 ? Math.round(n) : undefined }),
})
