import test from 'node:test'
import assert from 'node:assert/strict'
import { bassF, runOne } from '../run.js'
import { handModel, setAssumption, kitchen } from './helpers.js'

/*
 * Hand-worked 3-month case (handModel): Bass p = ln 2, q = 0, so F(1) = 0.5, F(2) = 0.75, F(3) = 0.875.
 * reachableMarket 1000, trialShare 1  ->  adopters 500, 250, 125.   CAC = 10 / 0.5 = 20, so marketing 20,000 buys 1,000: never the limit.
 * churn 0  ->  active 500, 750, 875.   orders 1, aov 100, commission 10%  ->  revenue = active x 100 x 0.9 = 45,000 / 67,500 / 78,750.
 * variable = active x (100 x 20%) = 10,000 / 15,000 / 17,500.  fixed = 5,000 + 5,000.  marketing 20,000.
 * costs = 40,000 / 45,000 / 47,500.   profit = 5,000 / 22,500 / 31,250.   cash from 100,000 = 105,000 / 127,500 / 158,750.
 * Revenue >= costs in all three months, so break-even is month 1.
 */
test('the 3-month hand case matches exactly', () => {
  const r = runOne(handModel(), {})
  assert.deepEqual([...r.newCustomers.slice(0, 3)].map(Math.round), [500, 250, 125])
  assert.deepEqual([...r.active.slice(0, 3)].map(Math.round), [500, 750, 875])
  assert.deepEqual([...r.revenue.slice(0, 3)], [45000, 67500, 78750])
  assert.deepEqual([...r.variable.slice(0, 3)].map(Math.round), [10000, 15000, 17500])
  assert.deepEqual([...r.costs.slice(0, 3)].map(Math.round), [40000, 45000, 47500])
  assert.deepEqual([...r.profit.slice(0, 3)].map(Math.round), [5000, 22500, 31250])
  assert.deepEqual([...r.cash.slice(0, 3)].map(Math.round), [105000, 127500, 158750])
  assert.equal(r.breakEven, 1)
  assert.equal(r.failedAt, null)
  assert.equal(r.bottleneck, null)
})
test('Bass curve: F(0) = 0, rises towards 1, and matches the closed form', () => {
  assert.equal(bassF(0, 0.03, 0.38), 0)
  assert.ok(Math.abs(bassF(1, Math.LN2, 0) - 0.5) < 1e-12)
  let prev = 0
  for (let t = 1; t <= 60; t++) { const f = bassF(t, 0.03, 0.38); assert.ok(f > prev && f < 1); prev = f }
  assert.ok(bassF(60, 0.03, 0.38) > 0.99)
})
test('halving marketing gives fewer customers when marketing is the limit', () => {
  const m = { ...handModel(), marketing: { monthlySpend: 4000, costPerVisitor: 10, source: 'your_input' } } // buys 200 a month, below the adopters
  const full = runOne(m, {}), half = runOne(m, {}, { policy: { marketingMultiplier: 0.5 } })
  assert.ok(half.active[2] < full.active[2])
  assert.equal(full.bottleneck.limit, 'marketing')
})
test('a failed run never recovers: nothing happens after the failure month', () => {
  const m = { ...handModel(), capital: { founderCash: 1000, funding: [] } }
  const r = runOne(setAssumption(m, 'rent', { low: 50000, likely: 50000, high: 50000 }), {})
  assert.equal(r.failedAt, 1)
  const cashAtFailure = r.cash[0]
  assert.ok(cashAtFailure < 0)
  for (let i = 1; i < r.cash.length; i++) { assert.equal(r.cash[i], cashAtFailure); assert.equal(r.revenue[i], 0); assert.equal(r.active[i], 0); assert.equal(r.costs[i], 0) }
  assert.equal(r.bottleneck.limit, 'cash')
})
test('cash below zero with funding still due is not yet a failure; with none left it is', () => {
  const base = { ...handModel(), capital: { founderCash: 1000, funding: [{ amount: 1_000_000, month: 4 }] } }
  const bad = setAssumption(base, 'rent', { low: 50000, likely: 50000, high: 50000 })
  const pending = runOne(bad, {})
  assert.equal(pending.negativeAt, 1)
  assert.equal(pending.failedAt, null)
  const none = runOne({ ...bad, capital: { founderCash: 1000, funding: [] } }, {})
  assert.equal(none.failedAt, 1)
})
test('capacity: demand above capacity is recorded as the first bottleneck and caps customers', () => {
  const r = runOne({ ...handModel(), capacity: { unitsPerDay: 1, source: 'your_input' } }, {})
  assert.equal(r.bottleneck.limit, 'capacity')
  assert.ok(r.active[0] <= 30 + 1e-9) // 1 order a day x 30 days, one order per customer
})
test('a higher price lowers demand (constant elasticity without a panel)', () => {
  const low = runOne(handModel(), {}, { policy: { price: 100 } }), high = runOne(handModel(), {}, { policy: { price: 150 } })
  assert.ok(high.active[0] < low.active[0])
})
test('a funding event adds cash in its month; setup cost is paid up front', () => {
  const m = { ...handModel(), capital: { founderCash: 100000, funding: [{ amount: 50000, month: 2 }] } }
  const withFunding = runOne(m, {}), without = runOne(handModel(), {})
  assert.equal(Math.round(withFunding.cash[1] - without.cash[1]), 50000)
  const setup = runOne({ ...handModel(), assumptions: [...handModel().assumptions, { key: 'setupCost', label: 's', unit: 'INR', low: 30000, likely: 30000, high: 30000, source: 'your_input' }] }, {})
  assert.equal(Math.round(without.cash[0] - setup.cash[0]), 30000)
})
test('bass.replenish lets churned customers rejoin, so a leaky business keeps customers longer', () => {
  const leaky = { ...setAssumption(handModel(), 'churn', { low: 0.3, likely: 0.3, high: 0.3 }), capital: { founderCash: 1e9, funding: [] } } // rich enough that no run fails
  const literal = runOne({ ...leaky, horizonMonths: 24 }, {}), replenish = runOne({ ...leaky, horizonMonths: 24, bass: { p: 0.03, q: 0.38, replenish: true } }, {})
  const literalBass = runOne({ ...leaky, horizonMonths: 24, bass: { p: 0.03, q: 0.38 } }, {})
  assert.ok(replenish.active[23] > literalBass.active[23])
  assert.ok(literal.active.length === 24)
})
test('runOne is deterministic and does not mutate the model', () => {
  const m = kitchen(), copy = JSON.stringify(m)
  const d = Object.fromEntries(m.assumptions.map((a) => [a.key, a.likely]))
  assert.deepEqual(runOne(m, d), runOne(m, d))
  assert.equal(JSON.stringify(m), copy)
})

/* ── optional extensions the existing screens need: direct CAC, referrals, payment lag, spend drag, monthly capacity ── */
const add = (m, ...a) => ({ ...m, assumptions: [...m.assumptions, ...a.map(([key, v, unit = 'x']) => ({ key, label: key, unit, low: v, likely: v, high: v, source: 'your_input' }))] })

test('a `cac` assumption is used as CAC directly: the same CAC as costPerVisitor / conversion changes nothing; a dearer one buys fewer customers', () => {
  const tight = { ...handModel(), marketing: { monthlySpend: 4000, costPerVisitor: 10, source: 'your_input' } } // marketing is the limit: 4,000 / 20 = 200
  const base = runOne(tight, {})
  assert.deepEqual([...runOne(add(tight, ['cac', 20, 'INR']), {}).active], [...base.active])
  assert.ok(runOne(add(tight, ['cac', 40, 'INR']), {}).active[2] < base.active[2])
})
test('`referral` adds new customers per active customer, so a referred business grows faster', () => {
  const tight = { ...handModel(), marketing: { monthlySpend: 4000, costPerVisitor: 10, source: 'your_input' } }
  assert.ok(runOne(add(tight, ['referral', 0.2, 'rate']), {}).active[2] > runOne(tight, {}).active[2])
})
test('payment lag: cash arrives a month after the sale, revenue is still booked in the month of the sale', () => {
  const r = runOne({ ...handModel(), paymentLag: 1 }, {})
  assert.equal(r.revenue[0], 45000)
  assert.equal(Math.round(r.cash[0]), 60000) // 100,000 - 40,000 costs, nothing received yet
  assert.equal(Math.round(r.cash[1]), 60000) // + 45,000 received for month 1 - 45,000 costs
  assert.equal(r.breakEven, 1) // break-even counts booked revenue, not cash
})
test('marketing diminishing returns: spending twice the reference spend raises CAC by 2^0.4', () => {
  const tight = { ...handModel(), marketing: { monthlySpend: 4000, costPerVisitor: 10, source: 'your_input', refSpend: 2000 } }
  const plain = runOne({ ...tight, marketing: { ...tight.marketing, refSpend: undefined } }, {})
  const drag = runOne(tight, {})
  assert.ok(Math.abs(drag.newCustomers[0] / plain.newCustomers[0] - 2 ** -0.4) < 1e-9)
})
test('a `capacityMonthly` assumption caps units and customers', () => {
  const r = runOne(add(handModel(), ['capacityMonthly', 300, 'x']), {})
  assert.ok(r.active[0] <= 300 + 1e-9)
  assert.equal(r.bottleneck.limit, 'capacity')
})
