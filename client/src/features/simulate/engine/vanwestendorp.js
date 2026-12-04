/*
 * Van Westendorp price sensitivity: four price questions -> cumulative curves -> an acceptable range and an optimal price.
 *   PMC point of marginal cheapness   (too cheap x not cheap)         lower end of the acceptable range
 *   PME point of marginal expensiveness (too expensive x not expensive) upper end
 *   OPP optimal price point            (too cheap x too expensive)
 *   IPP indifference price point       (cheap x expensive)
 * Copied from lib/sim/next.js so the engine has no dependency on shared core.
 * "Synthetic panel: a first read, not real demand": the panel's numbers are tagged ai_guess upstream.
 */
const round = (n, d = 0) => Math.round(n * 10 ** d) / 10 ** d

export function vanWestendorp(answers) {
  if (!answers.length) throw new Error('vanWestendorp needs at least one answer')
  const all = answers.flatMap((a) => [a.tooCheap, a.cheap, a.expensive, a.tooExpensive])
  const lo = Math.min(...all) * 0.9, hi = Math.max(...all) * 1.05
  const n = answers.length, steps = 80
  const grid = Array.from({ length: steps + 1 }, (_, i) => lo + ((hi - lo) * i) / steps)
  const share = (f) => grid.map((p) => answers.filter((a) => f(a, p)).length / n)
  const curves = {
    tooCheap: share((a, p) => a.tooCheap >= p),
    cheap: share((a, p) => a.cheap >= p),
    expensive: share((a, p) => a.expensive <= p),
    tooExpensive: share((a, p) => a.tooExpensive <= p),
  }
  curves.notCheap = curves.cheap.map((x) => 1 - x)
  curves.notExpensive = curves.expensive.map((x) => 1 - x)
  const cross = (a, b) => {
    for (let i = 0; i < grid.length; i++) {
      const d = a[i] - b[i]
      if (d === 0) {
        let j = i
        while (j + 1 < grid.length && a[j + 1] - b[j + 1] === 0) j++
        return (grid[i] + grid[j]) / 2
      }
      if (i && (a[i - 1] - b[i - 1]) * d < 0) {
        const d0 = a[i - 1] - b[i - 1]
        return grid[i - 1] + (grid[i] - grid[i - 1]) * (d0 / (d0 - d))
      }
    }
    return null
  }
  return { grid, curves, pmc: cross(curves.tooCheap, curves.notCheap), pme: cross(curves.tooExpensive, curves.notExpensive), opp: cross(curves.tooCheap, curves.tooExpensive), ipp: cross(curves.cheap, curves.expensive) }
}

/** Share still willing at price p: fully willing up to their "expensive" price, falling to none at "too expensive". */
export function willingAt(answers, p) {
  const one = (a) => (p <= a.expensive ? 1 : p >= a.tooExpensive ? 0 : (a.tooExpensive - p) / (a.tooExpensive - a.expensive))
  return answers.reduce((s, a) => s + one(a), 0) / answers.length
}

/** Demand at a price relative to the founder's own price. */
export const demandMultiplier = (answers, price, founderPrice) => {
  const base = willingAt(answers, founderPrice)
  return base > 0 ? Math.min(3, Math.max(0, willingAt(answers, price) / base)) : 1
}

/** trialShare = buy rate x 0.5 (x 0.3 for B2B SaaS, where synthetic intent is less reliable). */
export const trialShareOf = (buyRate, template) => buyRate * (template === 'b2b_saas' ? 0.3 : 0.5)

/** The `panel` block of the BusinessModel, built from interview answers. Returns { status: 'skipped' } when no range can be found. */
export function panelFromAnswers(answers, { founderPrice, buyRate, template }) {
  const vw = vanWestendorp(answers)
  if (vw.pmc === null || vw.pme === null || vw.opp === null || vw.pmc > vw.pme) return { status: 'skipped' }
  const grid = Array.from({ length: 11 }, (_, i) => 0.6 + i * 0.1)
  return {
    status: 'ok',
    low: round(vw.pmc),
    optimal: round(vw.opp),
    high: round(vw.pme),
    ipp: vw.ipp === null ? null : round(vw.ipp),
    buyRate,
    trialShare: round(trialShareOf(buyRate, template), 3),
    demandMultipliers: grid.map((g) => ({ price: round(founderPrice * g), multiplier: round(demandMultiplier(answers, founderPrice * g, founderPrice), 3) })),
  }
}

/** Demand multiplier at a price: the panel's curve if there is one (linear between points), else constant elasticity. */
export function demandAt(panel, elasticity, priceRatio, price) {
  const pts = panel?.status !== 'skipped' ? panel?.demandMultipliers : null
  if (pts?.length) {
    const s = [...pts].sort((a, b) => a.price - b.price)
    if (price <= s[0].price) return s[0].multiplier
    if (price >= s.at(-1).price) return s.at(-1).multiplier
    const i = s.findIndex((x) => x.price >= price)
    const [a, b] = [s[i - 1], s[i]]
    return a.multiplier + ((b.multiplier - a.multiplier) * (price - a.price)) / (b.price - a.price)
  }
  // capped at 3x, the same ceiling the panel's curve has: a deep price cut cannot conjure unlimited buyers
  return priceRatio > 0 ? Math.min(3, priceRatio ** -elasticity) : 1
}
