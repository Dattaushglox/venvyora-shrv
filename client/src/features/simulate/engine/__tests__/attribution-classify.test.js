import test from 'node:test'
import assert from 'node:assert/strict'
import { attribute, labelOf, CB_INSIGHTS, MAIN_RISK } from '../attribution.js'
import { outcomeClass, CLASSES, ADVICE } from '../classify.js'

const median = Array(36).fill(1000)
const f = (over) => ({ failedAt: 10, activeAtFailure: 800, shockFired: [], churnBase: 0.1, churnMax: 0.1, aovFactorMin: 1, ...over })

test('rule 1, no demand: customers at failure below 30% of the median run that month', () => {
  assert.equal(labelOf(f({ activeAtFailure: 299 }), median), 'demand')
  assert.equal(labelOf(f({ activeAtFailure: 300 }), median), 'cash') // 30% exactly is not below
})
test('rule 2, outcompeted: a competitor shock fired and churn or price passed its threshold', () => {
  assert.equal(labelOf(f({ shockFired: ['priceWar'], churnMax: 0.13 }), median), 'outcompeted')
  assert.equal(labelOf(f({ shockFired: ['priceWar'], aovFactorMin: 0.85 }), median), 'outcompeted')
  assert.equal(labelOf(f({ shockFired: ['priceWar'], churnMax: 0.11 }), median), 'cash') // fired but under the thresholds
  assert.equal(labelOf(f({ shockFired: ['supplyCost'], churnMax: 0.2 }), median), 'cash') // not a competitor shock
})
test('rule 3, cash: everything else; and demand is checked before competition', () => {
  assert.equal(labelOf(f(), median), 'cash')
  assert.equal(labelOf(f({ activeAtFailure: 10, shockFired: ['priceWar'], churnMax: 0.3 }), median), 'demand')
})
test('causes are shares of failed runs, sum to 1, and name the main risk with the plan wording', () => {
  const a = attribute([f(), f(), f({ activeAtFailure: 1 })], median)
  assert.equal(a.failedRuns, 3)
  assert.deepEqual(a.counts, { cash: 2, demand: 1, outcompeted: 0 })
  assert.ok(Math.abs(Object.values(a.causes).reduce((s, x) => s + x, 0) - 1) < 1e-12)
  assert.equal(a.mainRisk, MAIN_RISK.cash)
  assert.deepEqual(a.cbInsights, CB_INSIGHTS)
  assert.deepEqual(CB_INSIGHTS, { cash: 38, demand: 35, outcompeted: 20 })
})
test('no failed runs: no main risk, shares are zero', () => {
  const a = attribute([], median)
  assert.equal(a.mainRisk, null)
  assert.deepEqual(a.causes, { cash: 0, demand: 0, outcompeted: 0 })
})
test('classes: the rule at each boundary', () => {
  assert.equal(outcomeClass({ survival: 0.39, evidence: 100, defaultAlive: true }), 'Fragile')
  assert.equal(outcomeClass({ survival: 0.4, evidence: 39, defaultAlive: true }), 'Unproven')
  assert.equal(outcomeClass({ survival: 0.4, evidence: 40, defaultAlive: false }), 'Viable')
  assert.equal(outcomeClass({ survival: 0.7, evidence: 40, defaultAlive: true }), 'Viable') // 70% exactly is not above 70%
  assert.equal(outcomeClass({ survival: 0.71, evidence: 40, defaultAlive: false }), 'Viable') // high survival but not default alive
  assert.equal(outcomeClass({ survival: 0.71, evidence: 40, defaultAlive: true }), 'Resilient')
  assert.equal(outcomeClass({ survival: 0.95, evidence: 39, defaultAlive: true }), 'Unproven') // high survival on guesses is Unproven
})
test('every (S, E, defaultAlive) combination maps to exactly one class, and every class is reachable', () => {
  const seen = new Set()
  for (let s = 0; s <= 1.0001; s += 0.01) for (const e of [0, 20, 39, 39.9, 40, 70, 100]) for (const alive of [true, false]) {
    const c = outcomeClass({ survival: s, evidence: e, defaultAlive: alive })
    assert.ok(CLASSES.includes(c), `S=${s} E=${e} -> ${c}`)
    seen.add(c)
  }
  assert.equal(seen.size, 4)
  for (const c of CLASSES) assert.ok(ADVICE[c])
})
