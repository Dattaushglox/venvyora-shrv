/*
 * Why futures fail: each failed run gets one label by a plain rule, in this order:
 *   demand        customers at failure were below 30% of the median run's customers that month
 *   outcompeted   a competitor shock fired and churn rose 2 points or more, or price fell 10% or more
 *   cash          everything else: the demand was there, the burn was too high
 * The shares sit next to CB Insights' founder-reported 38 / 35 / 20 (an apples-to-oranges comparison: theirs overlap).
 */
export const CB_INSIGHTS = { cash: 38, demand: 35, outcompeted: 20 }
export const MAIN_RISK = { cash: 'Cash', demand: 'Demand', outcompeted: 'Competition' }
const DEMAND_SHARE = 0.3

export function labelOf(f, medianActive) {
  const median = medianActive[f.failedAt - 1]
  if (median > 0 && f.activeAtFailure < DEMAND_SHARE * median) return 'demand'
  if (f.shockFired.includes('priceWar') && (f.churnMax - f.churnBase >= 0.02 || f.aovFactorMin <= 0.9)) return 'outcompeted'
  return 'cash'
}

export function attribute(failed, medianActive) {
  const counts = { cash: 0, demand: 0, outcompeted: 0 }
  for (const f of failed) counts[labelOf(f, medianActive)]++
  const n = failed.length
  const causes = Object.fromEntries(Object.entries(counts).map(([k, c]) => [k, n ? c / n : 0]))
  const top = n ? Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0] : null
  return { failedRuns: n, counts, causes, mainRisk: top ? MAIN_RISK[top] : null, cbInsights: CB_INSIGHTS }
}
