/*
 * How much starting cash does the founder need? Binary search for the smallest founder cash whose survival through
 * month 24 reaches the target (default 70%), 1,000 runs per step on one shared seed. Survival never falls as cash rises
 * (same worlds, more money), so the search is sound. Range is up to ₹16.384 crore: 14 halvings reach ₹10,000.
 */
import { monteCarlo as realMonteCarlo } from './montecarlo.js'

export const CAPITAL_CEILING = 10_000 * 2 ** 14

export function capitalNeeded(model, opts = {}, deps = { monteCarlo: realMonteCarlo }) {
  const { target = 0.7, runs = 1000, seed = 7, tolerance = 10_000, shocks, scenario, policy } = opts
  let steps = 0
  const survivalAt = (cash) => {
    steps++
    return deps.monteCarlo({ ...model, capital: { ...model.capital, founderCash: cash } }, { runs, seed, shocks, scenario, policy }).survival
  }
  let lo = 0, hi = CAPITAL_CEILING
  if (survivalAt(hi) < target) return { amount: null, steps, target, reason: `Even ₹${(hi / 1e7).toFixed(1)} crore does not reach ${Math.round(target * 100)}% survival: the model itself needs to change.` }
  while (hi - lo > tolerance) {
    const mid = (lo + hi) / 2
    survivalAt(mid) >= target ? (hi = mid) : (lo = mid)
  }
  return { amount: Math.ceil(hi / 1000) * 1000, steps, target, tolerance }
}
