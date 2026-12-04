/*
 * The confidence report: how much to trust the result, in words and facts instead of one number.
 * Pure code, no AI: the same context always gives the same report, so every line can be checked.
 *
 * Five questions, each answered Low / Medium / High with the figures behind it and what would raise it:
 *   1. inputs      how much of the forecast rests on numbers somebody has tested
 *   2. precision   how steady the simulated odds are (sampling error of the Monte Carlo)
 *   3. spread      does the conclusion hold across the simulated futures
 *   4. agreement   do the council, the tornado and the committee point the same way
 *   5. market      what real evidence exists about customers, competitors and price
 * The overall level is the weakest assessed dimension, and the report says which one. There is deliberately no composite score.
 * The thresholds are our calibration choices; the report states them.
 */
import { rankTargets } from './agents.js'
import { num, round } from './validate.js'

export const LEVELS = ['Low', 'Medium', 'High']
const RANK = { Low: 0, Medium: 1, High: 2 }

// source tags from the client engine and from the v2 plan both appear in the wild
const SOURCE = { user: 'user', your_input: 'user', ai: 'ai', ai_guess: 'ai', benchmark: 'benchmark', test: 'test', evidence: 'test', sample: 'sample' }
const WEIGHT = { test: 1, benchmark: 0.6, user: 0.3, ai: 0.1, sample: 0.1 } // same weights as the engine's Evidence Score
const sourceOf = (a) => SOURCE[a.source] ?? 'ai'
const guessLike = (s) => s === 'ai' || s === 'sample'

const lakh = (n) => `${n < 0 ? '−' : ''}₹${(Math.abs(n) / 1e5).toFixed(1)} lakh`
const pct = (x) => `${Math.round(x * 100)}%`
const dim = (id, title, level, because, evidence, raise = []) => ({ id, title, level, because, evidence, raise })
const notAssessed = (id, title, why, raise) => dim(id, title, 'Not assessed', why, [], raise)

/** Dimension 1: share of the outcome that rests on tested or published numbers. */
function inputs(ctx) {
  const byLabel = Object.fromEntries(ctx.assumptions.map((a) => [a.label, a]))
  const drivers = (ctx.results?.what_drives_outcome ?? []).map((d) => ({ a: byLabel[d?.assumption], share: num(d?.share) ?? 0 })).filter((d) => d.a)
  const total = drivers.reduce((s, d) => s + d.share, 0)
  const given = num(ctx.results?.evidence_score_pct)
  const computed = total > 0 ? (100 * drivers.reduce((s, d) => s + d.share * WEIGHT[sourceOf(d.a)], 0)) / total : null
  const measure = given ?? computed
  if (measure === null) return notAssessed('inputs', 'How much of this rests on tested numbers', 'The results carry no evidence score or driver list.', ['Send results.what_drives_outcome from the simulation.'])
  const level = measure < 40 ? 'Low' : measure < 70 ? 'Medium' : 'High'
  const weak = drivers.filter((d) => guessLike(sourceOf(d.a))).slice(0, 3)
  const targets = rankTargets(ctx, 3).map((k) => ctx.assumptions.find((a) => a.key === k)?.label).filter(Boolean)
  return dim(
    'inputs', 'How much of this rests on tested numbers', level,
    level === 'High' ? 'Most of what moves the result has been tested or comes from a published benchmark.' : 'The assumptions that move the result most are mostly guesses nobody has tested.',
    [
      `Evidence share of the forecast: ${Math.round(measure)}% (Low below 40%, High from 70%).`,
      ...(weak.length ? [`Top drivers still guesses: ${weak.map((d) => `${d.a.label} (${sourceOf(d.a) === 'sample' ? 'sample' : 'AI guess'})`).join(', ')}.`] : []),
    ],
    targets.map((t) => `Run a cheap experiment on ${t.toLowerCase()}.`),
  )
}

/** Dimension 2: sampling error of the Monte Carlo survival estimate. This is arithmetic precision, not forecast accuracy. */
function precision(ctx) {
  const runs = num(ctx.results?.runs)
  const p = num(ctx.results?.survival_3y)
  if (!(runs > 0) || p === null) return notAssessed('precision', 'How steady the simulated odds are', 'The results carry no run count or survival share.', ['Send results.runs and results.survival_3y.'])
  const margin = 1.96 * Math.sqrt((p * (1 - p)) / runs)
  const level = margin <= 0.02 ? 'High' : margin <= 0.04 ? 'Medium' : 'Low'
  return dim(
    'precision', 'How steady the simulated odds are', level,
    'This measures sampling noise in the simulation only. It says nothing about whether the assumptions are right.',
    [`Survival ${pct(p)}, give or take ${round(margin * 100, 1)} points (95% interval) from ${runs.toLocaleString('en-IN')} runs (High within 2 points, Medium within 4).`],
    level === 'High' ? [] : ['Run more simulated futures; four times as many halves the margin.'],
  )
}

/** Dimension 3: does the conclusion survive the spread of futures. */
function spread(ctx) {
  const c = ctx.results?.cash_month_36_inr
  const [p10, p50, p90] = [num(c?.p10), num(c?.median), num(c?.p90)]
  if (p10 === null || p50 === null || p90 === null) return notAssessed('spread', 'Does the conclusion hold across futures', 'The results carry no cash range at month 36.', ['Send results.cash_month_36_inr.'])
  const level = p10 >= 0 ? 'High' : p50 >= 0 ? 'Medium' : 'Low'
  return dim(
    'spread', 'Does the conclusion hold across futures', level,
    level === 'High' ? 'Even the bad futures end with cash in hand.' : level === 'Medium' ? 'The typical future ends with cash, but a bad one runs out.' : 'The typical future ends without cash.',
    [`Cash at month 36: bad case ${lakh(p10)}, typical ${lakh(p50)}, good case ${lakh(p90)} (bad and good are the 10th and 90th percentiles).`],
    level === 'High' ? [] : ['Cut the costs or the cash needed that decide the bad case, then re-simulate.'],
  )
}

/** Dimension 4: do the independent voices agree. Missing voices make this "Not assessed", not "High". */
function agreement(ctx, { council, committee }) {
  const ex = council?.executioner?.riskiestAssumption
  const have = [ex, committee].some(Boolean)
  if (!have) return notAssessed('agreement', 'Do the council, tornado and committee agree', 'No council or committee output was supplied.', ['Run the council and the committee, then ask again.'])
  const evidence = []
  let flags = 0
  if (ex) {
    const labelOf = (k) => ctx.assumptions.find((a) => a.key === k)?.label
    const top = (ctx.results?.what_drives_outcome ?? []).slice(0, 2).map((d) => d?.assumption)
    const agrees = top.includes(labelOf(ex))
    if (!agrees) flags++
    evidence.push(agrees ? `The Idea Executioner's riskiest assumption (${labelOf(ex)}) is among the tornado's top two.` : `The Idea Executioner names ${labelOf(ex) ?? ex}, which is not among the tornado's top two drivers.`)
  }
  if (committee) {
    const n = (committee.disagreements ?? []).length
    flags += n
    evidence.push(n ? `The committee found ${n} place${n > 1 ? 's' : ''} where the council and the simulation disagree.` : 'The committee found no council-versus-simulation disagreement.')
    if (committee.capped) { flags++; evidence.push(`The judge's own verdict (${committee.model_verdict}) was held back by the engine to ${committee.verdict}.`) }
  }
  const level = flags === 0 ? 'High' : flags === 1 ? 'Medium' : 'Low'
  return dim('agreement', 'Do the council, tornado and committee agree', level, level === 'High' ? 'The independent voices point the same way.' : 'The voices disagree, so one of them is wrong or the evidence is thin.', evidence, flags ? ['Resolve each disagreement with a test before relying on the verdict.'] : [])
}

/** Dimension 5: real evidence about customers, competitors and price. Synthetic panels cap this at Medium. */
function market(ctx, { panel }) {
  const src = (k) => { const a = ctx.assumptions.find((x) => x.key === k); return a ? sourceOf(a) : null }
  const tested = ['price', 'marketSize'].filter((k) => src(k) === 'test')
  const panelOk = panel?.status === 'ok'
  const level = tested.length === 2 ? 'High' : panelOk || tested.length === 1 ? 'Medium' : 'Low'
  const evidence = [
    tested.length ? `Tested by the founder: ${tested.join(', ')}.` : 'Neither the price nor the market size has been tested.',
    panel ? (panelOk ? `Synthetic buyer panel: ${panel.valid} valid interviews. It is a first read, not real demand.` : `The buyer panel was skipped${panel.note ? `: ${panel.note}` : '.'}`) : 'No buyer panel was supplied.',
    'Competitors and their prices are AI guesses until the founder confirms them.',
  ]
  return dim('market', 'What real evidence exists about customers and price', level, level === 'High' ? 'Price and market size are backed by the founder\'s own data.' : 'Customer demand and price rest on estimates and synthetic buyers, not on real purchases.', evidence, level === 'High' ? [] : ['Pre-sell to a small group of real customers at your price.'])
}

/** The report. `extras` may carry the council output, the buyer panel and the committee output. */
export function confidenceReport(ctx, extras = {}) {
  const dimensions = [inputs(ctx), precision(ctx), spread(ctx), agreement(ctx, extras), market(ctx, extras)]
  const assessed = dimensions.filter((d) => d.level in RANK)
  const weakest = assessed.length ? assessed.reduce((w, d) => (RANK[d.level] < RANK[w.level] ? d : w)) : null
  const gaps = dimensions.filter((d) => d.level === 'Not assessed').map((d) => d.title)

  const raise = []
  for (const d of [...assessed].sort((a, b) => RANK[a.level] - RANK[b.level])) for (const r of d.raise) if (!raise.includes(r)) raise.push(r)

  return {
    overall: weakest
      ? { level: weakest.level, weakestLink: weakest.title, because: `Overall confidence is the weakest assessed dimension: ${weakest.title.toLowerCase()} is ${weakest.level}.` }
      : { level: 'Not assessed', weakestLink: null, because: 'Nothing could be assessed from the data supplied.' },
    dimensions,
    verdictContext: extras.committee
      ? `The committee's verdict is ${extras.committee.verdict}. The engine's outcome class (${ctx.outcome_class}) caps it at ${extras.committee.max_verdict}.`
      : `The engine's outcome class is ${ctx.outcome_class}.`,
    whatWouldRaiseIt: raise.slice(0, 4),
    notAssessed: gaps,
    limits: [
      'These are simulated odds under the founder\'s own assumptions, not a real-world probability.',
      'The Low, Medium and High thresholds are our calibration choices, stated here rather than measured.',
      'There is no single score on purpose: a number hides which part of the result is weak.',
    ],
  }
}
