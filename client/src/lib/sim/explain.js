// Plain-language readings of the numbers. Deterministic, so the app explains itself even with no AI key.
import { EVIDENCE_WEIGHT } from './engine.js'
import { EXPERIMENTS } from './templates.js'

const P = (x) => `${Math.round(x * 100)}%`

export function verdict({ mc }) {
  const s = mc.survival
  const tone = s >= 0.75 ? 'up' : s >= 0.5 ? 'warn' : 'down'
  const word = s >= 0.75 ? 'Looks viable' : s >= 0.5 ? 'Possible, with real risk' : 'Likely to run out of cash'
  const be = mc.medianBreakEven ? `month ${mc.medianBreakEven}` : 'not within three years'
  return {
    tone, word,
    headline: `${P(s)} of simulated futures never run out of cash.`,
    detail: `Typical break-even is ${be}. ${mc.dead12 > 0.05 ? `${P(mc.dead12)} run out within the first year.` : 'Very few run out in the first year.'}`,
  }
}

/** The 3 assumptions that matter most and are least proven: test these first. */
export function riskiest(venture, sens, n = 3) {
  const byKey = Object.fromEntries(venture.assumptions.map((a) => [a.key, a]))
  return sens.rows
    .map((r) => ({ ...r, a: byKey[r.key], gap: r.share * (1 - (EVIDENCE_WEIGHT[byKey[r.key]?.source] ?? 0.1)) }))
    .filter((r) => r.a && r.a.source !== 'test' && EXPERIMENTS[r.key])
    .sort((x, y) => y.gap - x.gap)
    .slice(0, n)
}

/** Concrete recommendations backed by the numbers. */
export function recommendations(venture, results, map) {
  const out = []
  const { mc, sens } = results
  const top = sens.rows[0]
  if (top) out.push({ title: `${top.label} decides this business`, detail: `It explains ${P(top.share)} of the difference between the good and bad outcomes. Get real evidence for it before spending on anything else.` })
  if (mc.bottleneck.share > 0.25)
    out.push({ title: `Capacity runs out around month ${mc.bottleneck.firstMonth}`, detail: `In ${P(mc.bottleneck.share)} of futures, demand outgrows what you can deliver. Plan the second shift, kitchen or hire before then — lost orders are lost customers.` })
  if (map?.best) {
    const p = map.best.price, cur = venture.levers?.priceMult ?? 1
    const spendNow = venture.levers?.marketing ?? map.baseSpend
    if (map.best.survival - mc.survival > 0.05) {
      const bits = []
      if (Math.abs(p - cur) > 1e-6) bits.push(`price ${p > cur ? 'up' : 'down'} ${Math.round(Math.abs(p - 1) * 100)}% from your base`)
      if (Math.abs(map.best.marketing - spendNow) > 1) bits.push(`marketing at ₹${Math.round(map.best.marketing).toLocaleString('en-IN')} a month`)
      if (bits.length) out.push({ title: `Try ${bits.join(' and ')}`, detail: `That combination survives in ${P(map.best.survival)} of futures, against ${P(mc.survival)} for the current plan.` })
    }
  }
  if (mc.dead12 > 0.15) out.push({ title: 'Raise or cut before launch', detail: `${P(mc.dead12)} of futures run out of cash within 12 months. Lower the launch cost or line up more capital first.` })
  return out.slice(0, 4)
}
