import test from 'node:test'
import assert from 'node:assert/strict'
import { CAPITAL_CEILING, capitalNeeded } from '../capital.js'
import { d2c, kitchen } from './helpers.js'

const threshold = (need) => (model) => ({ survival: model.capital.founderCash >= need ? 0.9 : 0.1 })

test('the search converges within ₹10,000 in 15 steps or fewer', () => {
  for (const need of [1, 123_456, 2_390_000, 40_000_000, 150_000_000]) {
    const r = capitalNeeded({ capital: { founderCash: 0, funding: [] } }, {}, { monteCarlo: threshold(need) })
    assert.ok(r.amount >= need && r.amount - need <= 11_000, `need ${need}, got ${r.amount}`)
    assert.ok(r.steps <= 15, `${r.steps} steps`)
  }
})
test('a model that cannot reach the target at the ceiling says so instead of guessing', () => {
  const r = capitalNeeded({ capital: { founderCash: 0, funding: [] } }, {}, { monteCarlo: () => ({ survival: 0.1 }) })
  assert.equal(r.amount, null)
  assert.match(r.reason, /needs to change/)
  assert.equal(r.steps, 1)
  assert.equal(CAPITAL_CEILING, 163_840_000)
})
test('every step uses the same seed and the requested number of runs', () => {
  const seen = []
  capitalNeeded({ capital: { founderCash: 0, funding: [] } }, { runs: 321, seed: 13 }, { monteCarlo: (m, o) => { seen.push(o); return { survival: m.capital.founderCash >= 1e6 ? 1 : 0 } } })
  assert.ok(seen.every((o) => o.runs === 321 && o.seed === 13))
})
test('a richer model needs less cash (real simulation)', () => {
  const poor = kitchen()
  const rich = { ...poor, assumptions: poor.assumptions.map((a) => (a.key === 'aov' ? { ...a, low: a.low * 1.4, likely: a.likely * 1.4, high: a.high * 1.4 } : a)) }
  const a = capitalNeeded(poor, { runs: 400 }), b = capitalNeeded(rich, { runs: 400 })
  assert.ok(b.amount <= a.amount, `${b.amount} vs ${a.amount}`)
  assert.ok(a.steps <= 15 && b.steps <= 15)
})
test('the real search is deterministic', () => {
  assert.deepEqual(capitalNeeded(d2c(), { runs: 300 }), capitalNeeded(d2c(), { runs: 300 }))
})
