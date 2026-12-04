/*
 * Adapter for the new screens (strategies, scenarios, burn, failure causes, verdict, customer panel, council).
 *
 * The screens import ONLY from this file. Today every function is built on top of the existing engine
 * (engine.js is not modified). The engine team can move any of these into engine.js / the Python engine
 * as long as the return shapes stay the same — see docs/features/next.md for the contract.
 */
import { HORIZON, monteCarlo, pickValues, rng, runPath, scenarios as engineScenarios } from './engine.js'
import { ADVICE, CLASSES, outcomeClass } from '../../features/simulate/engine/classify.js'

const P = (x) => `${Math.round(x * 100)}%`
const lakhs = (n) => (n >= 1e5 ? `₹${(n / 1e5).toFixed(1)}L` : `₹${Math.round(n).toLocaleString('en-IN')}`)
const fmt = (a, v) => (a.unit === '%' ? `${+(v * 100).toFixed(1)}%` : a.unit === '₹' ? lakhs(v) : a.unit === '×' ? `${v}×` : Math.round(v).toLocaleString('en-IN'))

/* ─────────────────────────── market scenarios: Downturn / Base / Boom ─────────────────────────── */
export const MARKETS = [
  { id: 'downturn', label: 'Downturn', detail: 'Fewer buyers, dearer ads, faster churn', mult: { marketSize: 0.75, cac: 1.25, churn: 1.15, ordersPerCustomer: 0.9 } },
  { id: 'base', label: 'Base', detail: 'Your assumptions as written', mult: {} },
  { id: 'boom', label: 'Boom', detail: 'More buyers, cheaper ads, stickier customers', mult: { marketSize: 1.25, cac: 0.85, churn: 0.9, ordersPerCustomer: 1.1 } },
]

/** A copy of the venture with every range scaled for that market. */
export function inMarket(venture, marketId = 'base') {
  const m = MARKETS.find((x) => x.id === marketId)?.mult || {}
  return {
    ...venture,
    assumptions: venture.assumptions.map((a) => {
      const k = m[a.key]
      if (!k) return a
      const cap = a.unit === '%' ? (v) => Math.min(0.95, v) : (v) => v
      return { ...a, low: cap(a.low * k), likely: cap(a.likely * k), high: cap(a.high * k) }
    }),
  }
}

/* ─────────────────────────── strategy presets ─────────────────────────── */
export const STRATEGIES = [
  { id: 'lean', label: 'Lean launch', detail: 'Half the marketing. Grow on word of mouth.', price: 1, spend: 0.5, raise: 0 },
  { id: 'balanced', label: 'Balanced', detail: 'Your current plan.', price: 1, spend: 1, raise: 0 },
  { id: 'aggressive', label: 'Aggressive marketing', detail: 'Double the marketing to grab the market early.', price: 1, spend: 2, raise: 0 },
  { id: 'premium', label: 'Premium price', detail: 'Price 20% higher, spend a little more to sell it.', price: 1.2, spend: 1.25, raise: 0 },
  { id: 'value', label: 'Value price', detail: 'Price 15% lower to win volume.', price: 0.85, spend: 1, raise: 0 },
  { id: 'raise', label: 'Raise at month 6', detail: 'Spend 1.5× now and pitch investors; 40% chance a round adds 30% more capital.', price: 1, spend: 1.5, raise: 0.3, raiseChance: 0.4 },
]

/**
 * Runs every strategy on the SAME simulated futures (same seed = common random numbers),
 * so differences come from the strategy, not from luck.
 * Recommendation: highest survival among the plans you control (not the fundraise, which depends on investors)
 * whose month-24 revenue clears 60% of the best — so "spend nothing" can't win by default.
 */
export function compareStrategies(venture, { market = 'base', runs = 1000, seed = 7 } = {}) {
  const v = inMarket(venture, market)
  const base = venture.levers
  const rows = STRATEGIES.map((s) => {
    const levers = { priceMult: (base.priceMult ?? 1) * s.price, marketing: base.marketing * s.spend, capital: base.capital }
    const run = (lv) => monteCarlo(v, { runs, seed, levers: lv })
    let r = run(levers)
    let survival = r.survival, breakEven18 = r.breakEven18
    if (s.raise) {
      // stand-in until the engine models the round itself: blend "round closes" and "round fails"
      const withRound = run({ ...levers, capital: levers.capital * (1 + s.raise) })
      survival = s.raiseChance * withRound.survival + (1 - s.raiseChance) * r.survival
      breakEven18 = s.raiseChance * withRound.breakEven18 + (1 - s.raiseChance) * r.breakEven18
    }
    return {
      ...s, levers, survival, breakEven18,
      rev24: r.months[23].rev50, cash36: r.months[HORIZON - 1].p50,
      medianBreakEven: r.medianBreakEven, dead12: r.dead12, months: r.months,
    }
  })
  const best = Math.max(...rows.map((r) => r.rev24))
  const floor = best * 0.6
  const eligible = rows.filter((r) => !r.raise && r.rev24 >= floor)
  const pick = [...eligible].sort((a, b) => b.survival - a.survival || b.rev24 - a.rev24)[0]
  const safest = [...rows].sort((a, b) => b.survival - a.survival)[0]
  return { rows, recommended: pick.id, safest: safest.id, floor, market }
}

/* ─────────────────────────── verdicts ─────────────────────────── */
/*
 * Two verdicts, one per reader (v2 plan):
 *   outcome class    the founder's verdict card, from the simulation alone: Fragile / Unproven / Viable / Resilient (classify.js)
 *   investment call  Invest / Test first / Pass for the Council and the investor report, never better than the class allows
 * Survival here is the figure the screens show: through all 36 months (stricter than the plan's month 24).
 */
export const VERDICTS = CLASSES
export const INVEST = ['Pass', 'Test first', 'Invest']
export const MAX_INVEST = { Fragile: 'Pass', Unproven: 'Test first', Viable: 'Test first', Resilient: 'Invest' }

export function verdictOf({ mc, evidence }) {
  const s = mc.survival
  // v2 reports default alive; the v1 engine does not, so there it means "survives and typically breaks even"
  const defaultAlive = mc.defaultAlive ?? (s > 0.7 && mc.medianBreakEven != null)
  const id = outcomeClass({ survival: s, evidence, defaultAlive })
  const tone = { Fragile: 'down', Unproven: 'warn', Viable: 'up', Resilient: 'up' }[id]
  const why = {
    Fragile: `Only ${P(s)} of futures survive three years. ${ADVICE.Fragile}`,
    Unproven: `${P(s)} of futures survive, but only ${evidence}% of the outcome rests on evidence. ${ADVICE.Unproven}`,
    Viable: `${P(s)} of futures survive three years on ${evidence}% evidence. ${ADVICE.Viable}`,
    Resilient: `${P(s)} of futures survive three years, ${evidence}% rests on evidence, and most futures are default alive. ${ADVICE.Resilient}`,
  }[id]
  return { id, rank: VERDICTS.indexOf(id), tone, why, advice: ADVICE[id], ceiling: MAX_INVEST[id] }
}

/** Caps an investment call (Invest / Test first / Pass) at what the outcome class allows. An unknown call becomes the ceiling. */
export function capVerdict(call, outcomeClass) {
  const max = MAX_INVEST[outcomeClass] ?? 'Pass'
  const i = INVEST.indexOf(call)
  return i < 0 ? max : INVEST[Math.min(i, INVEST.indexOf(max))]
}

/* ─────────────────────────── burn and costs ─────────────────────────── */
/** Month-by-month net cash flow of the realistic case (negative = burn). */
export function burn(venture) {
  const real = engineScenarios(venture)[1]
  const months = real.series.map((x, i) => ({ m: x.m, net: x.cash - (i ? real.series[i - 1].cash : venture.levers.capital - venture.assumptions.find((a) => a.key === 'startupCost').likely) }))
  const burning = months.filter((x) => x.net < 0)
  const peak = burning.length ? Math.min(...burning.map((x) => x.net)) : 0
  const lastBurn = burning.length ? burning[burning.length - 1].m : null
  return { months, peak, burnMonths: burning.length, lastBurn, totalBurn: burning.reduce((s, x) => s + x.net, 0) }
}

/** Startup vs monthly costs, at month 12 of the realistic case. */
export function costBreakdown(venture) {
  const v = pickValues(venture.assumptions, 'likely')
  const real = engineScenarios(venture)[1].series[11]
  const price = v.price * (venture.levers.priceMult ?? 1)
  const revenue = real.units * price
  const monthly = [
    { key: 'fixed', label: 'Fixed costs', value: v.fixedCosts },
    { key: 'marketing', label: 'Marketing', value: venture.levers.marketing },
    { key: 'unit', label: `Cost of ${Math.round(real.units).toLocaleString('en-IN')} units`, value: real.units * v.unitCost },
    { key: 'fees', label: 'Platform and payment fees', value: revenue * v.platformFee },
  ]
  return { startup: v.startupCost, capital: venture.levers.capital, monthly, monthlyTotal: monthly.reduce((s, x) => s + x.value, 0), revenue12: revenue }
}

/* ─────────────────────────── what runs out first, and why futures die ─────────────────────────── */
export const LIMITS = {
  cash: { label: 'Cash', detail: 'The bank balance goes below zero.' },
  capacity: { label: 'Capacity', detail: 'Demand passes what you can deliver.' },
  market: { label: 'Reachable market', detail: 'Marketing has reached 85% of the customers it can reach.' },
  none: { label: 'Nothing', detail: 'No limit is hit in 36 months.' },
}
export const CAUSES = {
  demand: 'Too few customers to cover costs',
  cash: 'Costs outran revenue before it grew',
  capacity: 'Capacity capped growth, then cash ran out',
  market: 'Ran out of reachable customers',
  competition: 'A competitor price cut hit',
}

export function failureAnalysis(venture, { runs = 1000, seed = 7 } = {}) {
  const r = rng(seed)
  const ctx = { ...venture }
  const first = { cash: 0, capacity: 0, market: 0, none: 0 }
  const firstMonth = { cash: [], capacity: [], market: [] }
  const causes = Object.fromEntries(Object.keys(CAUSES).map((k) => [k, 0]))
  let dead = 0
  for (let i = 0; i < runs; i++) {
    const vals = pickValues(venture.assumptions, r)
    const p = runPath(vals, ctx)
    const marketAt = p.months.find((x) => x.customers >= 0.85 * vals.marketSize)?.m ?? null
    const hits = [['cash', p.dead], ['capacity', p.firstBottleneck], ['market', marketAt]].filter(([, m]) => m != null)
    if (hits.length) {
      const [k, m] = hits.sort((a, b) => a[1] - b[1])[0]
      first[k]++; firstMonth[k].push(m)
    } else first.none++
    if (p.dead != null) {
      dead++
      const at = p.months[p.dead - 1]
      const costs = vals.fixedCosts + (venture.levers.marketing ?? 0)
      let c = 'cash'
      if (venture.shocks.includes('competitor') && p.dead >= 6) c = 'competition'
      else if (p.firstBottleneck != null && p.firstBottleneck < p.dead) c = 'capacity'
      else if (marketAt != null && marketAt <= p.dead) c = 'market'
      else if (at.revenue < 0.5 * costs) c = 'demand'
      causes[c]++
    }
  }
  const med = (xs) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : null)
  return {
    runs, dead,
    first: Object.entries(first).map(([k, n]) => ({ key: k, ...LIMITS[k], share: n / runs, month: k === 'none' ? null : med(firstMonth[k]) })).sort((a, b) => b.share - a.share),
    causes: Object.entries(causes).map(([k, n]) => ({ key: k, label: CAUSES[k], share: dead ? n / dead : 0, count: n })).filter((x) => x.count).sort((a, b) => b.count - a.count),
  }
}

/* ─────────────────────────── customer panel: Van Westendorp price sensitivity ─────────────────────────── */
/**
 * answers: [{ tooCheap, cheap, expensive, tooExpensive }] in ₹.
 * Returns the four curves over a price grid and the classic crossing points:
 *   PMC point of marginal cheapness (too cheap × not cheap), PME point of marginal expensiveness
 *   (too expensive × not expensive), OPP optimal price (too cheap × too expensive), IPP indifference (cheap × expensive).
 */
export function vanWestendorp(answers) {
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
  // first place the curves meet; if they touch along a stretch (e.g. both 0 between the answers), take its middle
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
  return {
    grid, curves,
    pmc: cross(curves.tooCheap, curves.notCheap),
    pme: cross(curves.tooExpensive, curves.notExpensive),
    opp: cross(curves.tooCheap, curves.tooExpensive),
    ipp: cross(curves.cheap, curves.expensive),
  }
}

/* ─────────────────────────── AI Council: cached/offline version ─────────────────────────── */
/** Built from the figures alone. Used for the sample startups (instant demo) and when no AI is available. */
export function councilFromFigures(venture, results, { strategies, failures } = {}) {
  const { mc, sens, evidence } = results
  const byKey = Object.fromEntries(venture.assumptions.map((a) => [a.key, a]))
  const riskiest = sens.rows.find((r) => byKey[r.key]?.source !== 'test') || sens.rows[0]
  const price = byKey.price.likely * (venture.levers.priceMult ?? 1)
  const v = verdictOf(results)
  const rec = strategies?.rows.find((r) => r.id === strategies.recommended)
  const cause = failures?.causes?.[0]
  const b = burn(venture)
  return {
    analysts: {
      executioner: {
        headline: `${riskiest.label} is the assumption that kills this.`,
        points: [
          `It drives ${P(riskiest.share)} of the spread between good and bad outcomes.`,
          `Its range is ${fmt(byKey[riskiest.key], byKey[riskiest.key].low)} to ${fmt(byKey[riskiest.key], byKey[riskiest.key].high)} and nobody has measured it yet.`,
          cause ? `When futures die, the most common reason is: ${cause.label.toLowerCase()} (${P(cause.share)} of failures).` : 'Very few futures die, so the risk is a slow start, not a crash.',
        ],
        assumption: riskiest.key,
      },
      microscope: {
        headline: `Who actually buys: ${venture.oneLiner.split(/[,.]/)[0].replace(/^./, (c) => c.toLowerCase())}.`,
        points: [
          `Each active customer buys about ${byKey.ordersPerCustomer.likely} times a month; ${P(byKey.churn.likely)} of them stop each month.`,
          `The plan assumes ${Math.round(byKey.marketSize.likely).toLocaleString('en-IN')} reachable customers. Name the first 100 before believing that.`,
        ],
      },
      forge: {
        headline: venture.competitors?.length ? `You are up against ${venture.competitors.map((c) => c.name).slice(0, 3).join(', ')}.` : 'Name the alternative your customer uses today.',
        points: (venture.competitors || []).slice(0, 3).map((c) => `${c.name}: ${c.note}`),
      },
      pricing: {
        headline: `₹${Math.round(price).toLocaleString('en-IN')} is a guess until someone pays it.`,
        points: ['Three price points to test, each run through the same futures:'],
        prices: [0.9, 1, 1.15].map((m) => ({ mult: (venture.levers.priceMult ?? 1) * m, label: m === 1 ? 'Current' : m < 1 ? 'Volume' : 'Premium', price: Math.round(price * m) })),
      },
    },
    judge: {
      verdict: capVerdict('Test first', v.id),
      memo: `${v.why} ${rec ? `The committee would back the “${rec.label}” plan (${P(rec.survival)} survival) once ${riskiest.label.toLowerCase()} has been tested.` : ''}`,
      conditions: [
        `Run the experiment for ${riskiest.label.toLowerCase()} and re-simulate.`,
        b.totalBurn < 0 ? `Hold ${lakhs(-b.totalBurn)} after launch costs: the realistic case burns that much before it turns positive.` : 'Keep three months of costs in reserve for a bad start.',
        ...(mc.dead12 > 0.15 ? [`Cut the ${P(mc.dead12)} chance of running out in year one before raising money.`] : []),
      ],
    },
  }
}

