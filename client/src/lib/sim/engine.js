/*
 * Venvyora simulation engine (browser build).
 *
 * Deterministic maths only — the AI never produces a number here. Every input comes from the
 * assumption sheet, where each assumption is a range { low, likely, high } with a source.
 *
 * The Python engine (ml-service/app/features/engine.py, stream A) implements the same contract:
 *   simulate(venture, { runs, seed }) → { months[], kpis, bottleneck }
 * so the UI can switch to it without changes. See docs/features/engine.md.
 */

export const HORIZON = 36

/* ── shocks the founder can toggle in the stress lab ── */
export const SHOCKS = [
  { id: 'competitor', label: 'A competitor cuts prices 20%', detail: 'From month 6: customers leave 30% faster and each new one costs 25% more to win.', tone: 'down' },
  { id: 'supply', label: 'Supply costs rise 15%', detail: 'From month 4, every unit costs 15% more to make or deliver.', tone: 'down' },
  { id: 'funding', label: 'Funding arrives 4 months late', detail: '30% of the capital lands in month 5 instead of at launch.', tone: 'down' },
  { id: 'slump', label: 'Demand drops 30% for six months', detail: 'Months 8–13: a slow season, a bad review cycle or a new rule.', tone: 'down' },
  { id: 'festive', label: 'Festive season lifts demand 25%', detail: 'Months 10–11: Diwali, wedding season or year-end budgets.', tone: 'up' },
]

/* ── random numbers: seeded, so the same inputs always give the same answer ── */
export function rng(seed = 42) {
  let a = seed >>> 0
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Triangular distribution: the simplest honest way to sample "low / most likely / high". */
function tri(r, lo, mode, hi) {
  if (hi <= lo) return mode
  const u = r(), c = (mode - lo) / (hi - lo)
  return u < c ? lo + Math.sqrt(u * (hi - lo) * (mode - lo)) : hi - Math.sqrt((1 - u) * (hi - lo) * (hi - mode))
}

const byKey = (assumptions) => Object.fromEntries(assumptions.map((a) => [a.key, a]))

/** One set of values: pick = 'likely' | 'good' | 'bad' | a random function. */
export function pickValues(assumptions, pick = 'likely') {
  const out = {}
  for (const a of assumptions) {
    if (typeof pick === 'function') out[a.key] = tri(pick, a.low, a.likely, a.high)
    else if (pick === 'likely') out[a.key] = a.likely
    else {
      const goodIsHigh = a.better !== 'low'
      out[a.key] = (pick === 'good') === goodIsHigh ? a.high : a.low
    }
  }
  return out
}

/**
 * One 36-month path. `v` = values for every assumption, `ctx` = levers, shocks and model settings.
 * Keeps simulating after cash goes negative so sensitivity can compare paths.
 */
export function runPath(v, ctx) {
  const { levers = {}, shocks = [], paymentLag = 0, elasticity = 1.5, refMarketing } = ctx
  const has = (id) => shocks.includes(id)
  const priceMult = levers.priceMult ?? 1
  const price = v.price * priceMult
  const marketing = levers.marketing ?? v.marketing ?? 0
  const capital = levers.capital ?? v.capital ?? 0
  const demandMult = Math.pow(priceMult, -elasticity) // higher price → fewer buyers
  const churnMult = Math.pow(priceMult, elasticity * 0.5)
  // diminishing returns: each extra rupee of marketing reaches a slightly less likely buyer
  const spendDrag = refMarketing && marketing > 0 ? Math.pow(marketing / refMarketing, 0.4) : 1
  const late = has('funding') ? 0.3 : 0

  let cash = capital * (1 - late) - v.startupCost
  let customers = 0
  const receivables = Array(paymentLag).fill(0)
  const months = []
  let dead = null, breakEven = null, firstBottleneck = null, lostUnits = 0

  for (let m = 1; m <= HORIZON; m++) {
    const comp = has('competitor') && m >= 6
    const season = (has('slump') && m >= 8 && m <= 13 ? 0.7 : 1) * (has('festive') && (m === 10 || m === 11) ? 1.25 : 1)
    const cac = v.cac * spendDrag * (comp ? 1.25 : 1)
    const churn = Math.min(0.95, v.churn * churnMult * (comp ? 1.3 : 1))
    const room = Math.max(0, 1 - customers / v.marketSize)

    const paid = (marketing / cac) * room * demandMult * season
    const referred = v.referral * customers * room
    customers = customers * (1 - churn) + paid + referred

    const demand = customers * v.ordersPerCustomer * season
    const units = Math.min(demand, v.capacity)
    const bottleneck = demand > v.capacity * 1.001
    if (bottleneck) { lostUnits += demand - units; firstBottleneck ??= m }

    const revenue = units * price
    const unitCost = v.unitCost * (has('supply') && m >= 4 ? 1.15 : 1)
    const costs = units * unitCost + revenue * v.platformFee + v.fixedCosts + marketing
    const profit = revenue - costs

    receivables.push(revenue)
    const received = receivables.shift()
    cash += received - costs + (late && m === 5 ? capital * late : 0)

    if (dead === null && cash < 0) dead = m
    if (breakEven === null && profit > 0) breakEven = m
    months.push({ m, customers, units, demand, revenue, profit, cash, bottleneck })
  }
  return { months, dead, breakEven, firstBottleneck, lostUnits, endCash: months[HORIZON - 1].cash, cash24: months[23].cash }
}

const pct = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))))]
const median = (xs) => (xs.length ? pct([...xs].sort((a, b) => a - b), 0.5) : null)

/** Monte Carlo: sample every assumption from its range, many times. */
export function monteCarlo(venture, { runs = 2000, seed = 7, levers, shocks } = {}) {
  const r = rng(seed)
  const ctx = { ...venture, levers: levers ?? venture.levers, shocks: shocks ?? venture.shocks }
  const cashByMonth = Array.from({ length: HORIZON }, () => new Float64Array(runs))
  const revByMonth = Array.from({ length: HORIZON }, () => new Float64Array(runs))
  const deadAt = [], breakEvens = [], bottleneckFirst = []
  let survived = 0, be18 = 0, dead12 = 0, withBottleneck = 0

  for (let i = 0; i < runs; i++) {
    const p = runPath(pickValues(venture.assumptions, r), ctx)
    p.months.forEach((mo, j) => { cashByMonth[j][i] = mo.cash; revByMonth[j][i] = mo.revenue })
    if (p.dead === null) survived++; else deadAt.push(p.dead)
    if (p.dead !== null && p.dead <= 12) dead12++
    if (p.breakEven !== null && p.breakEven <= 18 && (p.dead === null || p.dead > p.breakEven)) be18++
    if (p.breakEven !== null) breakEvens.push(p.breakEven)
    if (p.firstBottleneck !== null) { withBottleneck++; bottleneckFirst.push(p.firstBottleneck) }
  }

  const deadSorted = [...deadAt].sort((a, b) => a - b)
  const months = cashByMonth.map((col, j) => {
    const s = Array.from(col).sort((a, b) => a - b)
    const rv = Array.from(revByMonth[j]).sort((a, b) => a - b)
    const deadSoFar = deadSorted.filter((d) => d <= j + 1).length
    return { m: j + 1, p10: pct(s, 0.1), p50: pct(s, 0.5), p90: pct(s, 0.9), rev50: pct(rv, 0.5), alive: 1 - deadSoFar / runs }
  })

  return {
    runs,
    months,
    survival: survived / runs,
    breakEven18: be18 / runs,
    dead12: dead12 / runs,
    medianBreakEven: median(breakEvens),
    medianDeath: median(deadAt),
    bottleneck: { share: withBottleneck / runs, firstMonth: median(bottleneckFirst) },
  }
}

/** Best / realistic / worst: every assumption at its good, likely or bad end. */
export function scenarios(venture, { levers, shocks } = {}) {
  const ctx = { ...venture, levers: levers ?? venture.levers, shocks: shocks ?? venture.shocks }
  return ['bad', 'likely', 'good'].map((k) => {
    const p = runPath(pickValues(venture.assumptions, k), ctx)
    const minCash = Math.min(...p.months.map((x) => x.cash))
    const rev12 = p.months.slice(0, 12).reduce((s, x) => s + x.revenue, 0)
    return {
      id: k, label: { bad: 'Worst case', likely: 'Realistic', good: 'Best case' }[k],
      dead: p.dead, breakEven: p.breakEven, minCash, endCash: p.endCash, rev12,
      customers: p.months[HORIZON - 1].customers, series: p.months, firstBottleneck: p.firstBottleneck,
    }
  })
}

/**
 * Sensitivity ("what kills you"): move one assumption to its bad and good end, others at likely,
 * and measure cash at month 24. The widest swings decide the business.
 */
export function sensitivity(venture, { levers, shocks } = {}) {
  const ctx = { ...venture, levers: levers ?? venture.levers, shocks: shocks ?? venture.shocks }
  const base = pickValues(venture.assumptions, 'likely')
  const baseCash = runPath(base, ctx).cash24
  const rows = venture.assumptions
    .filter((a) => a.high > a.low)
    .map((a) => {
      const goodIsHigh = a.better !== 'low'
      const bad = runPath({ ...base, [a.key]: goodIsHigh ? a.low : a.high }, ctx).cash24
      const good = runPath({ ...base, [a.key]: goodIsHigh ? a.high : a.low }, ctx).cash24
      return { key: a.key, label: a.label, bad, good, swing: Math.abs(good - bad) }
    })
    .sort((a, b) => b.swing - a.swing)
  const total = rows.reduce((s, r) => s + r.swing, 0) || 1
  return { baseCash, rows: rows.map((r) => ({ ...r, share: r.swing / total })) }
}

/** How much of the outcome rests on evidence rather than guesses. 0–100. */
export const EVIDENCE_WEIGHT = { test: 1, benchmark: 0.6, user: 0.3, ai: 0.1, sample: 0.1 }
export function evidenceScore(venture, sens) {
  const share = Object.fromEntries(sens.rows.map((r) => [r.key, r.share]))
  let score = 0
  for (const a of venture.assumptions) score += (share[a.key] || 0) * (EVIDENCE_WEIGHT[a.source] ?? 0.1)
  return Math.round(score * 100)
}

/** Decision map: survival over a grid of price × marketing spend. */
export const PRICE_STEPS = [0.8, 0.9, 1, 1.1, 1.2, 1.3]
export const SPEND_STEPS = [0.5, 0.75, 1, 1.5, 2]
export function decisionMap(venture, { shocks, runs = 250 } = {}) {
  const baseSpend = venture.levers?.marketing ?? byKey(venture.assumptions).marketing?.likely ?? 0
  const capital = venture.levers?.capital
  const cells = []
  for (const s of SPEND_STEPS)
    for (const p of PRICE_STEPS) {
      const res = monteCarlo(venture, { runs, seed: 11, shocks, levers: { priceMult: p, marketing: baseSpend * s, capital } })
      cells.push({ price: p, spend: s, marketing: baseSpend * s, survival: res.survival, breakEven18: res.breakEven18 })
    }
  const best = [...cells].sort((a, b) => b.survival - a.survival || b.breakEven18 - a.breakEven18)[0]
  return { cells, best, baseSpend }
}

/** Everything a screen needs, in one call. */
export function analyse(venture, opts = {}) {
  const mc = monteCarlo(venture, opts)
  const sc = scenarios(venture, opts)
  const sens = sensitivity(venture, opts)
  return { mc, scenarios: sc, sens, evidence: evidenceScore(venture, sens) }
}
