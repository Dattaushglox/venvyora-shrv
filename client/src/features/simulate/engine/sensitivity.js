/*
 * Tornado: which assumption moves the outcome most. Each assumption is pinned to its low, then its high; 1,000 runs each on
 * the SAME seeds as the baseline, so a difference is the assumption, not luck.
 *   mode "sampled" (default) the other assumptions keep their full uncertainty; swing = change in survival through month 24.
 *   mode "likely"            the other assumptions sit at likely, as the plan words it. Every run is then identical, so survival
 *                            is 0 or 1 and carries no information; swing is the change in median month-24 cash (rupees) instead.
 * Misses interactions between assumptions: the full Monte Carlo still captures joint uncertainty.
 */
import { monteCarlo as realMonteCarlo } from './montecarlo.js'

export function tornado(model, opts = {}, deps = { monteCarlo: realMonteCarlo }) {
  const { runs = 1000, seed = 7, mode = 'sampled', shocks, scenario, policy } = opts
  const likelyPins = Object.fromEntries(model.assumptions.map((a) => [a.key, a.likely]))
  const go = (pins) => deps.monteCarlo(model, { runs, seed, shocks, scenario, policy, pins })
  const rows = []
  for (const a of model.assumptions) {
    if (!(a.high > a.low)) continue
    const mk = (x) => go(mode === 'likely' ? { ...likelyPins, [a.key]: x } : { [a.key]: x })
    const lo = mk(a.low), hi = mk(a.high)
    const swing = mode === 'likely' ? Math.abs(hi.cash24.p50 - lo.cash24.p50) : Math.abs(hi.survival - lo.survival)
    // cashSwing is always measured: when survival sits at 0% or 100% for every pin, it is the only signal of what matters
    rows.push({ key: a.key, label: a.label, low: a.low, high: a.high, swing, cashSwing: Math.abs(hi.cash24.p50 - lo.cash24.p50), survivalAtLow: lo.survival, survivalAtHigh: hi.survival, cash24AtLow: lo.cash24.p50, cash24AtHigh: hi.cash24.p50 })
  }
  return rows.sort((x, y) => y.swing - x.swing || y.cashSwing - x.cashSwing)
}
