/*
 * Six strategies on the same seeds (common random numbers), so the comparison is the strategy, not luck.
 * Price points come from the buyer panel; without one, from the council's pricing; without that, likely x 0.85 / 1 / 1.2.
 * Recommendation: the highest survival that meets the founder's minimum monthly profit at month 24, with a one-line reason.
 * A fundraise is never recommended (it is a financing event, not a way of running the business: do not let deal mechanics
 * decide what the business should). It is still shown, so the founder can see what it would buy.
 */
import { monteCarlo as realMonteCarlo } from './montecarlo.js'

const round = (n) => Math.round(n)

export function pricePoints(model) {
  const aov = model.assumptions.find((a) => a.key === 'aov').likely
  const p = model.panel
  if (p?.status === 'ok' && p.low && p.optimal && p.high) return { penetration: round(p.low * 1.02), value: round(p.optimal), premium: round(p.high * 0.98), source: 'panel' }
  const c = model.council?.pricing
  if (c?.penetration && c?.value && c?.premium) return { penetration: c.penetration, value: c.value, premium: c.premium, source: 'council' }
  return { penetration: round(aov * 0.85), value: round(aov), premium: round(aov * 1.2), source: 'default' }
}

export function strategyList(model, { raiseAmount } = {}) {
  const pp = pricePoints(model)
  return [
    { id: 'lean', label: 'Lean launch', detail: '0.5x marketing', policy: { marketingMultiplier: 0.5 } },
    { id: 'aggressive', label: 'Aggressive marketing', detail: '2x marketing', policy: { marketingMultiplier: 2 } },
    { id: 'penetration', label: 'Penetration price', detail: `₹${pp.penetration}, just above the low end`, policy: { price: pp.penetration } },
    { id: 'value', label: 'Value price', detail: `₹${pp.value}, the optimal price`, policy: { price: pp.value } },
    { id: 'premium', label: 'Premium price', detail: `₹${pp.premium}, just below the high end`, policy: { price: pp.premium } },
    { id: 'raise', label: 'Raise at month 6', detail: 'Funding added at month 6', policy: { extraFunding: [{ amount: raiseAmount ?? model.capital.founderCash * 0.5, month: 6 }] } },
  ]
}

export function compareStrategies(model, opts = {}, deps = { monteCarlo: realMonteCarlo }) {
  const { runs = 5000, seed = 7, minProfit = 0, shocks, scenario, allowRaise = false, raiseAmount } = opts
  const run = (policy) => deps.monteCarlo(model, { runs, seed, shocks, scenario, policy })
  const summarise = (r) => ({ survival: r.survival, breakEvenP50: r.breakEven.p50, runwayP50: r.runway.p50, cashNeededP50: r.cashNeeded.p50, profitP50AtMonth24: r.bands.profit[Math.min(24, r.bands.profit.length) - 1].p50, cash24P50: r.cash24.p50 })
  const baseline = { id: 'baseline', label: 'Today', policy: {}, ...summarise(run({})) }
  const rows = strategyList(model, { raiseAmount }).map((s) => { const x = summarise(run(s.policy)); return { ...s, ...x, meetsTarget: x.profitP50AtMonth24 >= minProfit } })

  const pool = rows.filter((r) => allowRaise || r.id !== 'raise')
  const meeting = pool.filter((r) => r.meetsTarget)
  const best = (list) => [...list].sort((a, b) => b.survival - a.survival || b.cash24P50 - a.cash24P50)[0]
  const pct = (x) => `${Math.round(x * 100)}%`
  let recommended = null
  if (meeting.length) {
    const w = best(meeting)
    recommended = { id: w.id, reason: w.survival > baseline.survival ? `${w.label}: survival ${pct(w.survival)} vs ${pct(baseline.survival)} today.` : `${w.label} is the best of the six, but it does not beat today's ${pct(baseline.survival)}.` }
  } else {
    const w = best(pool)
    recommended = { id: w.id, reason: `None of the six reaches ₹${Math.round(minProfit).toLocaleString('en-IN')} a month by month 24; ${w.label} has the highest survival (${pct(w.survival)}).` }
  }
  return { baseline, rows, recommended, pricePoints: pricePoints(model) }
}
