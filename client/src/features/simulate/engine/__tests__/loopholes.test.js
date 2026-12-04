/*
 * One test per loophole closed in the engine review (5 Dec 2026). Each test fails on the old behaviour.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runOne, BRIDGE_MONTHS } from '../run.js'
import { monteCarlo } from '../montecarlo.js'
import { analyse } from '../index.js'
import { BusinessModel } from '../schema.js'
import { importance, evidenceScore } from '../bayes.js'
import { demandAt } from '../vanwestendorp.js'
import { economics, likelyValues } from '../economics.js'
import { handModel, kitchen, d2c, setAssumption } from './helpers.js'

// loses about ₹40,000 a month, so cash goes below zero in month 1
const broke = (funding, over = {}) => setAssumption({ ...handModel(over), capital: { founderCash: 1000, funding } }, 'rent', { low: 50000, likely: 50000, high: 50000 })

test('money promised years away does not keep a broke business alive (it used to: any later funding event did)', () => {
  assert.equal(runOne(broke([{ amount: 1, month: 36 }], { horizonMonths: 36 }), {}).failedAt, 1)
  assert.equal(runOne(broke([{ amount: 1_000_000, month: 1 + BRIDGE_MONTHS + 1 }]), {}).failedAt, 1)
})

test('a bridge holds only when the money due within it covers the hole', () => {
  assert.equal(runOne(broke([{ amount: 1_000_000, month: 1 + BRIDGE_MONTHS }]), {}).failedAt, null)
  assert.equal(runOne(broke([{ amount: 1, month: 2 }]), {}).failedAt, 1)
})

test('a delayed round now hurts: the same money six months late kills the run', () => {
  const m = broke([{ amount: 1_000_000, month: 2 }])
  assert.equal(runOne(m, {}).failedAt, null)
  assert.equal(runOne(m, {}, { shocks: ['fundingDelay'] }).failedAt, 1)
})

test('customers never exceed the reachable market, however many demand multipliers stack up', () => {
  const m = { ...handModel({ horizonMonths: 24 }), capital: { founderCash: 1e9, funding: [] } }
  const r = runOne(m, {}, { scenario: 'boom', shocks: ['festive'], policy: { price: 30 } }) // price x0.3 -> demand x3, boom x1.2
  const won = r.newCustomers.reduce((s, x) => s + x, 0)
  assert.ok(won <= 1000 + 1e-6, `won ${won} of a 1,000-person market`)
  const rep = runOne({ ...m, bass: { p: Math.LN2, q: 0, replenish: true } }, {}, { scenario: 'boom', policy: { price: 30 } })
  assert.ok(Math.max(...rep.active) <= 1000 + 1e-6)
})

test('a deep price cut cannot conjure unlimited demand: constant elasticity is capped at 3x like the panel curve', () => {
  assert.equal(demandAt(null, 1.5, 0.05, 5), 3)
  assert.ok(Math.abs(demandAt(null, 1.5, 0.8, 80) - 0.8 ** -1.5) < 1e-12)
})

test('a zero or negative price policy is ignored instead of producing infinite demand or free goods', () => {
  const m = handModel()
  assert.deepEqual(Array.from(runOne(m, {}, { policy: { price: 0 } }).revenue), Array.from(runOne(m, {}).revenue))
  assert.deepEqual(Array.from(runOne(m, {}, { policy: { price: -50 } }).revenue), Array.from(runOne(m, {}).revenue))
})

test('payment fees follow the price actually charged (they used to stay at the list price through a price war)', () => {
  const eco = economics(likelyValues(d2c()), 'd2c')
  const v = likelyValues(d2c())
  assert.equal(eco.feePct, v.paymentFeePct)
  assert.ok(Math.abs(eco.variable - (v.aov * (1 - v.grossMargin) + v.shippingPerOrder)) < 1e-9)
  const pinned = { ...d2c(), assumptions: d2c().assumptions.map((a) => ({ ...a, low: a.likely, high: a.likely })), capital: { founderCash: 1e9, funding: [] } }
  const calm = runOne(pinned, {}), war = runOne(pinned, {}, { shocks: ['priceWar'] })
  const m = 5 // month 6: the war has started
  const feeCalm = calm.variable[m] - calm.units[m] * eco.variable, feeWar = war.variable[m] - war.units[m] * eco.variable
  assert.ok(feeWar / war.units[m] < feeCalm / calm.units[m], 'the fee per unit falls with the price')
})

test('the schema refuses negative values, percentages above 100 and rates above 1', () => {
  const bad = (key, patch) => BusinessModel.safeParse(setAssumption(kitchen(), key, patch)).success
  assert.equal(bad('rent', { low: -5000 }), false)
  assert.equal(bad('foodCostPct', { high: 140 }), false)
  assert.equal(bad('churn', { high: 1.5 }), false)
  assert.equal(bad('rent', { low: 0 }), true)
})

test('a short horizon cannot flatter the outcome class: analyse always looks to month 24', () => {
  const r = analyse(handModel({ horizonMonths: 6 }), { runs: 200, include: [] })
  assert.equal(r.summary.survivalMonth, 24)
  assert.equal(r.summary.horizonMonths, 24)
})

test('when survival never moves, the evidence weights fall back to the cash swing instead of scoring 0 forever', () => {
  assert.deepEqual(importance([{ swing: 0, cashSwing: 3 }, { swing: 0, cashSwing: 1 }]), [0.75, 0.25])
  assert.deepEqual(importance([{ swing: 0.2, cashSwing: 9 }, { swing: 0.2, cashSwing: 1 }]), [0.5, 0.5])
  const m = { ...kitchen(), experiments: [{ assumption: 'conversion', n: 5000, k: 350 }] }
  const flat = m.assumptions.map((a) => ({ key: a.key, swing: 0, cashSwing: a.key === 'conversion' ? 100 : 1 }))
  assert.ok(evidenceScore(m, flat) > 10)
})

test('run counts are validated, so a bad request cannot freeze the worker or return undefined percentiles', () => {
  assert.throws(() => monteCarlo(kitchen(), { runs: 0 }), /runs/)
  assert.throws(() => monteCarlo(kitchen(), { runs: 1e9 }), /runs/)
  assert.throws(() => monteCarlo(kitchen(), { runs: 10.5 }), /runs/)
})

test('default alive is judged across all runs, not on the single median run', () => {
  const r = monteCarlo(kitchen(), { runs: 1000 })
  assert.ok(r.defaultAliveShare >= 0 && r.defaultAliveShare <= 1)
  assert.equal(r.defaultAlive, r.defaultAliveShare >= 0.5)
})

test('the demand-failure yardstick is the median business still trading, so it does not collapse to zero', () => {
  const poor = { ...kitchen(), capital: { founderCash: 150000, funding: [] } }
  const r = monteCarlo(poor, { runs: 1000 })
  const m = 23
  assert.ok(r.survivalCurve[m] < 0.5, 'most runs are dead by month 24 in this case')
  if (r.survivalCurve[m] > 0) assert.ok(r.medianActive[m] > 0)
})

test('payback means the business returned everything put in, not that an investor cheque arrived', () => {
  const m = { ...broke([{ amount: 1_000_000, month: 2 }], { horizonMonths: 12 }), capital: { founderCash: 100000, funding: [{ amount: 1_000_000, month: 2 }] } }
  const r = monteCarlo(m, { runs: 50 })
  const rc = r.pnl.realistic
  assert.ok(rc[0].cash < 100000 && rc[1].cash >= 100000, 'the cheque alone lifts cash back above the founder stake (the old rule called this payback)')
  assert.equal(r.breakEven.paybackMonth, null) // a loss-making business never pays back
})

test('price moves the customers you win even when the marketing budget is the limit (a higher price used to lose nobody)', () => {
  for (const m of [kitchen(), d2c()]) {
    const at = (priceMultiplier) => runOne(m, {}, { policy: { priceMultiplier } })
    const base = at(1), dear = at(1.4), cheap = at(0.8)
    assert.equal(base.bottleneck.limit, 'marketing', 'the fixtures are marketing-bound, the case the bug hid in')
    // constant elasticity 1.5: x1.4 keeps 1.4^-1.5 of buyers, x0.8 wins 0.8^-1.5 as many
    assert.ok(Math.abs(dear.newCustomers[5] / base.newCustomers[5] - demandAt(null, 1.5, 1.4)) < 1e-9, 'a higher price wins fewer new customers')
    assert.ok(Math.abs(cheap.newCustomers[5] / base.newCustomers[5] - demandAt(null, 1.5, 0.8)) < 1e-9, 'a lower price wins more new customers')
    assert.ok(dear.active[11] < base.active[11] && base.active[11] < cheap.active[11])
  }
})

test('doubling the price no longer guarantees survival', () => {
  const s = (pm) => monteCarlo(kitchen(), { runs: 500, seed: 7, policy: { priceMultiplier: pm } }).survival
  assert.ok(s(2) < 0.99, `survival at twice the price was ${s(2)}`)
})

test('demand shocks and scenarios reach the customers you win even when the marketing budget is the limit (a slump or a boom used to change nothing)', () => {
  for (const m of [kitchen(), d2c()]) {
    const base = runOne(m, {})
    assert.equal(base.bottleneck.limit, 'marketing')
    const ratio = (r, i) => r.newCustomers[i] / base.newCustomers[i]
    // the first month of each window: everything before it is identical, so the ratio is the shock's own factor
    assert.ok(Math.abs(ratio(runOne(m, {}, { shocks: ['slump'] }), 7) - 0.7) < 1e-9, 'slump: month 8 new customers x 0.7')
    assert.ok(Math.abs(ratio(runOne(m, {}, { shocks: ['festive'] }), 9) - 1.25) < 1e-9, 'festive: month 10 new customers x 1.25')
    // Boom: demand x 1.2 and CAC x 0.85, so a marketing-bound business wins 1.2 / 0.85 as many in month 1 (it used to be 1 / 0.85)
    assert.ok(Math.abs(ratio(runOne(m, {}, { scenario: 'boom' }), 0) - 1.2 / 0.85) < 1e-9, 'boom: demand counts, not only the cheaper CAC')
  }
})
