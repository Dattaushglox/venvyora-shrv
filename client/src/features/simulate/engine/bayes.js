/*
 * Learning from experiments: Beta-Binomial updating for rate assumptions (conversion, churn).
 *   prior Beta(a, b) with mean = likely;  after k successes in n trials:  Beta(a + k, b + n - k)
 * Prior strength by source: ai_guess about 10 (weak, easy to overturn), benchmark and your_input about 40 (medium).
 * Improvement over the plan's wording: a prior is never wider than the range the founder gave. The strength is raised to
 * whatever makes the Beta's variance match the range's PERT variance, so logging an experiment narrows the fan chart
 * instead of (in the worst case) widening it.
 */
import { beta, pert } from './pert.js'
import { rng } from './rng.js'
import { isRateType } from './schema.js'

export const STRENGTH = { ai_guess: 10, benchmark: 40, your_input: 40, evidence: 40 }
const MAX_STRENGTH = 5000
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))

/** Beta(alpha, beta) with mean = likely. `n` is alpha + beta, the prior's weight in trials. */
export function priorFromRange(low, likely, high, source, given = null) {
  const mu = clamp(likely, 1e-6, 1 - 1e-6)
  const pm = (low + 4 * likely + high) / 6
  const pertVar = ((pm - low) * (high - pm)) / 7
  const fit = pertVar > 0 ? (mu * (1 - mu)) / pertVar - 1 : MAX_STRENGTH
  const base = given ? given.alpha + given.beta : STRENGTH[source] ?? STRENGTH.ai_guess
  const n = clamp(Math.max(base, fit), 2, MAX_STRENGTH)
  return { alpha: mu * n, beta: (1 - mu) * n, n }
}

/** Beta(a + k, b + n - k). */
export function update(prior, n, k) {
  if (!(n >= 0) || !(k >= 0) || k > n) throw new Error('update needs 0 <= k <= n')
  return { alpha: prior.alpha + k, beta: prior.beta + n - k }
}

export const betaMean = (d) => d.alpha / (d.alpha + d.beta)

/** P10 and P90 of a Beta, by a fixed-seed sample: deterministic, so widths can be compared. */
export function betaBand(d, draws = 4000) {
  const r = rng(12345)
  const xs = Array.from({ length: draws }, () => beta(d.alpha, d.beta, r)).sort((a, b) => a - b)
  return { p10: xs[Math.floor(0.1 * (draws - 1))], p90: xs[Math.floor(0.9 * (draws - 1))] }
}
export const betaWidth = (d) => { const b = betaBand(d); return b.p90 - b.p10 }

const cache = new WeakMap() // posteriors are recomputed for every simulation call otherwise; keyed by model object and its experiments

/** For every rate assumption with logged experiments: prior, posterior and widths. Other assumptions are not listed. */
export function posteriors(model) {
  const sig = JSON.stringify([model.experiments, model.assumptions.map((a) => [a.key, a.low, a.likely, a.high, a.source, a.prior])])
  const hit = cache.get(model)
  if (hit?.sig === sig) return hit.out
  const out = {}
  for (const a of model.assumptions) {
    if (!isRateType(a)) continue
    const trials = model.experiments.filter((e) => e.assumption === a.key)
    if (!trials.length) continue
    const prior = priorFromRange(a.low, a.likely, a.high, a.source, a.prior)
    const n = trials.reduce((s, e) => s + e.n, 0)
    const k = trials.reduce((s, e) => s + e.k, 0)
    const posterior = update(prior, n, k)
    out[a.key] = { prior, posterior, n, k, widthStart: betaWidth(prior), widthNow: betaWidth(posterior) }
  }
  cache.set(model, { sig, out })
  return out
}

/** The remaining width of an assumption's distribution as a share of where it started (1 = nothing learned). */
export const remainingWidth = (posts, key) => (posts[key] ? Math.min(1, posts[key].widthNow / posts[key].widthStart) : 1)

/** Evidence Score = 100 x sum of w x (1 - widthNow / widthStart), w = the assumption's share of total tornado swing. */
export function evidenceScore(model, tornado) {
  const posts = posteriors(model)
  const total = tornado.reduce((s, t) => s + t.swing, 0)
  if (!(total > 0)) return 0
  const sum = tornado.reduce((s, t) => s + (t.swing / total) * (1 - remainingWidth(posts, t.key)), 0)
  return clamp(100 * sum, 0, 100)
}

/** What to test next: tornado swing x remaining width, largest first. */
export function testNext(model, tornado) {
  const posts = posteriors(model)
  return tornado
    .map((t) => ({ key: t.key, label: t.label, swing: t.swing, remainingWidth: remainingWidth(posts, t.key), score: t.swing * remainingWidth(posts, t.key) }))
    .sort((a, b) => b.score - a.score)
}

/** One draw of an assumption: from the posterior when experiments exist for it, else from its PERT range. */
export const drawAssumption = (a, r, posts) => (posts[a.key] ? beta(posts[a.key].posterior.alpha, posts[a.key].posterior.beta, r) : pert(a.low, a.likely, a.high, r))
