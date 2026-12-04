import test from 'node:test'
import assert from 'node:assert/strict'
import { tornado } from '../sensitivity.js'
import { compareStrategies, pricePoints, strategyList } from '../strategies.js'
import { monteCarlo } from '../montecarlo.js'
import { kitchen } from './helpers.js'

/** A fake monteCarlo that records how it was called and returns a plausible summary. */
const spy = (survivalOf = () => 0.5) => {
  const calls = []
  const fn = (model, o) => {
    calls.push(o)
    const sv = survivalOf(o)
    return { survival: sv, cash24: { p10: 0, p50: sv * 1000, p90: 2000 }, runway: { p50: 37 }, cashNeeded: { p50: 0 }, breakEven: { p50: 10 }, bands: { profit: Array.from({ length: 36 }, () => ({ p50: sv * 100 })) } }
  }
  return { fn, calls }
}

test('tornado: every row has the promised shape and rows are sorted by swing, largest first', () => {
  const rows = tornado(kitchen(), { runs: 300 })
  assert.ok(rows.length >= 8)
  for (const r of rows) assert.deepEqual(Object.keys(r).slice(0, 5), ['key', 'label', 'low', 'high', 'swing'])
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i - 1].swing >= rows[i].swing)
})
test('tornado: low and high are pinned on the same seeds as the baseline (the seed is passed through)', () => {
  const { fn, calls } = spy()
  tornado(kitchen(), { runs: 123, seed: 99 }, { monteCarlo: fn })
  assert.ok(calls.length >= 16)
  assert.ok(calls.every((c) => c.seed === 99 && c.runs === 123))
  assert.ok(calls.every((c) => Object.keys(c.pins).length === 1))
})
test('tornado: a good value never lowers survival below the bad value for conversion', () => {
  const rows = tornado(kitchen(), { runs: 500 })
  const c = rows.find((r) => r.key === 'conversion')
  assert.ok(c.survivalAtHigh >= c.survivalAtLow)
})
test('tornado "likely" mode pins every other assumption and ranks by cash instead of survival', () => {
  const { fn, calls } = spy()
  tornado(kitchen(), { runs: 50, mode: 'likely' }, { monteCarlo: fn })
  assert.ok(calls.every((c) => Object.keys(c.pins).length === kitchen().assumptions.length))
  const rows = tornado(kitchen(), { runs: 50, mode: 'likely' })
  assert.ok(rows[0].swing >= rows.at(-1).swing)
})
test('strategies: the six presets, on the same seeds and runs', () => {
  const m = kitchen()
  assert.deepEqual(strategyList(m).map((s) => s.id), ['lean', 'aggressive', 'penetration', 'value', 'premium', 'raise'])
  const { fn, calls } = spy()
  compareStrategies(m, { runs: 777, seed: 5 }, { monteCarlo: fn })
  assert.equal(calls.length, 7) // today + six
  assert.ok(calls.every((c) => c.seed === 5 && c.runs === 777))
})
test('strategies: what each preset changes', () => {
  const byId = Object.fromEntries(strategyList(kitchen()).map((s) => [s.id, s.policy]))
  assert.equal(byId.lean.marketingMultiplier, 0.5)
  assert.equal(byId.aggressive.marketingMultiplier, 2)
  assert.equal(byId.raise.extraFunding[0].month, 6)
  assert.ok(byId.penetration.price < byId.value.price && byId.value.price < byId.premium.price)
})
test('price points: the panel first, then the council, then likely x 0.85 / 1 / 1.2', () => {
  const m = kitchen()
  assert.deepEqual(pricePoints(m), { penetration: 238, value: 280, premium: 336, source: 'default' })
  assert.deepEqual(pricePoints({ ...m, council: { pricing: { penetration: 229, value: 279, premium: 349 } } }), { penetration: 229, value: 279, premium: 349, source: 'council' })
  const withPanel = { ...m, council: { pricing: { penetration: 1, value: 2, premium: 3 } }, panel: { status: 'ok', low: 200, optimal: 250, high: 330 } }
  assert.deepEqual(pricePoints(withPanel), { penetration: 204, value: 250, premium: 323, source: 'panel' })
})
test('strategies: the recommendation is the highest survival that meets the profit target, and is stable', () => {
  const m = kitchen()
  const a = compareStrategies(m, { runs: 600, minProfit: 0 }), b = compareStrategies(m, { runs: 600, minProfit: 0 })
  assert.deepEqual(a.recommended, b.recommended)
  const meeting = a.rows.filter((r) => r.meetsTarget && r.id !== 'raise')
  if (meeting.length) assert.equal(a.recommended.id, [...meeting].sort((x, y) => y.survival - x.survival || y.cash24P50 - x.cash24P50)[0].id)
  assert.ok(a.recommended.reason.length > 10)
})
test('strategies: a fundraise is never recommended, even when it has the highest survival; none meeting the target says so', () => {
  const m = kitchen()
  const { fn } = spy((o) => (o.policy?.extraFunding ? 0.99 : 0.5))
  const r = compareStrategies(m, { runs: 10 }, { monteCarlo: fn })
  assert.notEqual(r.recommended.id, 'raise')
  const none = compareStrategies(m, { runs: 10, minProfit: 1e9 }, { monteCarlo: fn })
  assert.match(none.recommended.reason, /None of the six/)
  const allowed = compareStrategies(m, { runs: 10, allowRaise: true }, { monteCarlo: fn })
  assert.equal(allowed.recommended.id, 'raise')
})
test('strategies: policies change real outcomes (aggressive marketing differs from lean)', () => {
  const m = kitchen()
  const lean = monteCarlo(m, { runs: 400, policy: { marketingMultiplier: 0.5 } }), big = monteCarlo(m, { runs: 400, policy: { marketingMultiplier: 2 } })
  assert.notEqual(lean.cash24.p50, big.cash24.p50)
})
