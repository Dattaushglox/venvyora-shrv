import { pickValues, rng, runPath } from '@/lib/sim/engine.js'
import { TEMPLATES, fromTemplate } from '@/lib/sim/templates.js'

/**
 * Death month (99 = survives) of each simulated future of the sample cloud kitchen, with and without
 * a competitor price war. Same random draws for both, so the switch is a fair comparison. Computed once.
 */
let cache = null
export function outcomes(n = 1500) {
  if (cache && cache.calm.length >= n) return cache
  const v = fromTemplate(TEMPLATES[0])
  const r = rng(11)
  const calm = new Int16Array(n), war = new Int16Array(n)
  for (let i = 0; i < n; i++) {
    const vals = pickValues(v.assumptions, r)
    calm[i] = runPath(vals, { ...v, shocks: [] }).dead ?? 99
    war[i] = runPath(vals, { ...v, shocks: ['competitor'] }).dead ?? 99
  }
  cache = { calm, war }
  return cache
}
/** 0, 1 or 2 = the year a future runs out of cash; 3 = it survives all three. */
export const deadYearOf = (month) => (month > 36 ? 3 : Math.ceil(month / 12) - 1)
