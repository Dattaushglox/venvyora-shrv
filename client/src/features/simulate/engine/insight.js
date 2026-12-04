/*
 * Aspects taken from the AI agents' decision engine, done in plain code on the simulation's own output:
 *   unitEconomics  is a loss a stage or a structure? (contribution per sale, lifetime value to cost to win a customer, payback)
 *   skew           do good outcomes outweigh bad ones? (winners compound faster than a linear instinct expects)
 *   confidence     how far to trust the result, in words and facts, NO composite score; the overall level is the weakest dimension
 *   narrative      plain-language lines for the verdict card and for screen readers
 * The thresholds are our calibration choices and the report says so.
 */
import { economics, likelyValues } from './economics.js'

const lakh = (n) => `${n < 0 ? '−' : ''}₹${(Math.abs(n) / 1e5).toFixed(1)} lakh`
const pct = (x) => `${Math.round(x * 100)}%`
const round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d

export function unitEconomics(model) {
  const v = likelyValues(model)
  const eco = economics(v, model.template)
  const contribution = v.aov * (1 - eco.commission) * eco.keep - eco.variable - v.aov * eco.feePct
  const perMonth = contribution * eco.orders
  // the same CAC the simulation uses: a direct `cac` assumption wins over cost per visitor / conversion
  const cac = Number.isFinite(v.cac) ? v.cac : model.marketing.costPerVisitor / Math.max(v.conversion, 1e-6)
  const ltv = v.churn > 0 ? perMonth / v.churn : null
  const ltvToCac = ltv !== null && cac > 0 ? ltv / cac : null
  const paybackMonths = perMonth > 0 ? cac / perMonth : null
  // structural: every sale loses money, or a customer returns less than they cost to win. stage: the unit works; the losses buy growth.
  const lossKind = contribution <= 0 || (ltvToCac !== null && ltvToCac < 1) ? 'structural' : 'stage'
  return { contributionPerOrder: round(contribution), cac: round(cac, 0), ltvToCac: ltvToCac === null ? null : round(ltvToCac), paybackMonths: paybackMonths === null ? null : round(paybackMonths), lossKind }
}

export function skew(summary) {
  const { p10, p50, p90 } = summary.cash24
  const up = p90 - p50, down = p50 - p10
  const ratio = down > 0 ? up / down : up > 0 ? Infinity : 1
  return { up: Math.round(up), down: Math.round(down), ratio: Number.isFinite(ratio) ? round(ratio, 2) : null, label: ratio >= 1.5 ? 'right-skewed' : ratio <= 0.67 ? 'left-skewed' : 'roughly symmetric' }
}

const RANK = { Low: 0, Medium: 1, High: 2 }
const dim = (id, title, level, because, evidence, raise = []) => ({ id, title, level, because, evidence, raise })

/** @param a the analyse() output: { summary, evidenceScore, tornado, scenarios, testNext } */
export function confidence(model, a) {
  const s = a.summary
  const dims = []

  const E = a.evidenceScore
  const weak = (a.tornado ?? []).slice(0, 3).map((t) => model.assumptions.find((x) => x.key === t.key)).filter((x) => x && x.source === 'ai_guess')
  dims.push(E === null || E === undefined
    ? dim('inputs', 'How much of this rests on tested numbers', 'Not assessed', 'The tornado was not run.', [], [])
    : dim('inputs', 'How much of this rests on tested numbers', E < 40 ? 'Low' : E < 70 ? 'Medium' : 'High', E >= 70 ? 'Most of what moves the result has been tested.' : 'The assumptions that move the result most are mostly untested guesses.',
      [`Evidence Score ${Math.round(E)} of 100 (Low below 40, High from 70).`, ...(weak.length ? [`Top drivers still AI guesses: ${weak.map((x) => x.label).join(', ')}.`] : [])],
      (a.testNext ?? []).slice(0, 3).map((t) => `Run a cheap experiment on ${t.label.toLowerCase()}.`)))

  const margin = 1.96 * Math.sqrt((s.survival * (1 - s.survival)) / s.runs)
  dims.push(dim('precision', 'How steady the simulated odds are', margin <= 0.02 ? 'High' : margin <= 0.04 ? 'Medium' : 'Low', 'This measures sampling noise only, not whether the assumptions are right.',
    [`Survival ${pct(s.survival)}, give or take ${round(margin * 100)} points (95%) from ${s.runs.toLocaleString('en-IN')} runs.`], margin <= 0.02 ? [] : ['Run more simulated futures.']))

  const { p10, p50 } = s.cash24
  dims.push(dim('spread', 'Does the conclusion hold across futures', p10 >= 0 ? 'High' : p50 >= 0 ? 'Medium' : 'Low', p10 >= 0 ? 'Even the bad futures end with cash in hand.' : p50 >= 0 ? 'The typical future ends with cash, but a bad one runs out.' : 'The typical future ends without cash.',
    [`Cash at month ${s.survivalMonth}: bad ${lakh(p10)}, typical ${lakh(p50)}, good ${lakh(s.cash24.p90)}.`], p10 >= 0 ? [] : ['Cut the costs or the cash needed that decide the bad case.']))

  const sc = a.scenarios
  if (sc?.downturn && sc?.base) {
    const drop = sc.base.survival - sc.downturn.survival
    dims.push(dim('stress', 'Does it survive a downturn', drop <= 0.1 ? 'High' : drop <= 0.25 ? 'Medium' : 'Low', drop <= 0.1 ? 'A downturn barely changes the odds.' : 'A downturn changes the odds a lot.', [`Survival ${pct(sc.base.survival)} in the base case, ${pct(sc.downturn.survival)} in a downturn.`], drop <= 0.1 ? [] : ['Build more runway before launch.']))
  } else dims.push(dim('stress', 'Does it survive a downturn', 'Not assessed', 'Scenarios were not run.', [], []))

  const tested = ['aov', 'reachableMarket'].filter((k) => model.assumptions.find((x) => x.key === k)?.source === 'evidence')
  const panel = model.panel?.status === 'ok'
  dims.push(dim('market', 'What real evidence exists about customers and price', tested.length === 2 ? 'High' : panel || tested.length === 1 ? 'Medium' : 'Low', tested.length === 2 ? 'Price and market size are backed by the founder\'s own data.' : 'Demand and price rest on estimates and synthetic buyers, not real purchases.',
    [tested.length ? `Tested: ${tested.join(', ')}.` : 'Neither order value nor market size has been tested.', panel ? 'A synthetic buyer panel exists: a first read, not real demand.' : 'No buyer panel.'], tested.length === 2 ? [] : ['Pre-sell to a small group of real customers at your price.']))

  const assessed = dims.filter((d) => d.level in RANK)
  const weakest = assessed.reduce((w, d) => (!w || RANK[d.level] < RANK[w.level] ? d : w), null)
  const raise = []
  for (const d of [...assessed].sort((x, y) => RANK[x.level] - RANK[y.level])) for (const r of d.raise) if (!raise.includes(r)) raise.push(r)
  return {
    overall: weakest ? { level: weakest.level, weakestLink: weakest.title, because: `Overall confidence is the weakest assessed dimension: ${weakest.title.toLowerCase()} is ${weakest.level}.` } : { level: 'Not assessed', weakestLink: null, because: 'Nothing could be assessed.' },
    dimensions: dims,
    whatWouldRaiseIt: raise.slice(0, 4),
    limits: ['These are simulated odds under the founder\'s own assumptions, not a real-world probability.', 'The Low, Medium and High thresholds are our calibration choices.', 'There is no single score on purpose: a number hides which part of the result is weak.'],
  }
}

/** Plain sentences for the verdict card and for screen readers. */
export function narrative(model, a) {
  const s = a.summary
  const lines = [`About ${pct(s.survival)} of ${s.runs.toLocaleString('en-IN')} simulated futures are still operating at month ${s.survivalMonth}.`]
  lines.push(`At month ${s.survivalMonth}, cash is ${lakh(s.cash24.p50)} in the typical future, below ${lakh(s.cash24.p10)} in one in ten and above ${lakh(s.cash24.p90)} in one in ten.`)
  lines.push(s.breakEven.p50 ? `The typical break-even month is ${s.breakEven.p50}${s.breakEven.neverShare > 0 ? `; ${pct(s.breakEven.neverShare)} of futures never break even` : ''}.` : `More than half of the futures never break even within ${s.horizonMonths} months.`)
  if (a.causes?.mainRisk) lines.push(`When futures fail, the main risk is ${a.causes.mainRisk.toLowerCase()} (${pct(Math.max(...Object.values(a.causes.causes)))} of failures).`)
  if (a.class) lines.push(`Outcome class: ${a.class}.${a.confidence ? ` Overall confidence: ${a.confidence.overall.level}.` : ''}`)
  return lines
}
