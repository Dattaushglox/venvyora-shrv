import test from 'node:test'
import assert from 'node:assert/strict'
import { STRENGTH, betaBand, betaMean, betaWidth, evidenceScore, posteriors, priorFromRange, remainingWidth, testNext, update } from '../bayes.js'
import { kitchen } from './helpers.js'

const withExperiment = (n = 200, k = 14) => ({ ...kitchen(), experiments: [{ assumption: 'conversion', n, k }] })
const torn = [{ key: 'conversion', label: 'Visitor to first order', swing: 0.3 }, { key: 'aov', label: 'Average order value', swing: 0.1 }, { key: 'churn', label: 'Churn', swing: 0.1 }]

test('the prior has mean = likely, and a stronger source gives a stronger prior', () => {
  const weak = priorFromRange(0.0, 0.5, 1.0, 'ai_guess'), medium = priorFromRange(0.0, 0.5, 1.0, 'benchmark')
  assert.ok(Math.abs(betaMean(weak) - 0.5) < 1e-12)
  assert.ok(Math.abs(betaMean(medium) - 0.5) < 1e-12)
  assert.ok(medium.n > weak.n)
  assert.equal(STRENGTH.ai_guess, 10)
  assert.equal(STRENGTH.benchmark, 40)
  assert.equal(STRENGTH.your_input, 40)
  assert.equal(weak.n, 10) // a range as wide as 0 to 1 needs no extra strength
})
test('a prior is never wider than the range it was built from', () => {
  const p = priorFromRange(0.02, 0.04, 0.07, 'ai_guess')
  const pertSd = Math.sqrt((((0.02 + 0.16 + 0.07) / 6 - 0.02) * (0.07 - (0.02 + 0.16 + 0.07) / 6)) / 7)
  const sd = Math.sqrt((p.alpha * p.beta) / ((p.alpha + p.beta) ** 2 * (p.alpha + p.beta + 1)))
  assert.ok(sd <= pertSd * 1.01, `prior sd ${sd} vs range sd ${pertSd}`)
  assert.ok(p.n > STRENGTH.ai_guess) // raised from the weak default to match the range
})
test('update is Beta(alpha + k, beta + n - k)', () => {
  assert.deepEqual(update({ alpha: 2, beta: 48 }, 200, 14), { alpha: 16, beta: 234 })
  assert.deepEqual(update({ alpha: 2, beta: 48 }, 0, 0), { alpha: 2, beta: 48 })
  assert.throws(() => update({ alpha: 1, beta: 1 }, 5, 6))
  assert.throws(() => update({ alpha: 1, beta: 1 }, -1, 0))
})
test('logging "200 visitors, 14 orders" on conversion narrows its P10 to P90', () => {
  const p = posteriors(withExperiment())
  assert.ok(p.conversion.widthNow < p.conversion.widthStart)
  assert.ok(remainingWidth(p, 'conversion') < 1)
  assert.equal(remainingWidth(p, 'aov'), 1) // not a rate, nothing learned
  assert.ok(Math.abs(betaMean(p.conversion.posterior) - 0.06) < 0.03)
})
test('the Evidence Score rises with the experiment and stays between 0 and 100', () => {
  const before = evidenceScore(kitchen(), torn), after = evidenceScore(withExperiment(), torn)
  assert.equal(before, 0)
  assert.ok(after > before)
  for (const n of [1, 50, 200, 5000, 100000]) { const s = evidenceScore(withExperiment(n, Math.round(n * 0.07)), torn); assert.ok(s >= 0 && s <= 100, `n=${n} -> ${s}`) }
  assert.equal(evidenceScore(withExperiment(), []), 0)
})
test('more trials narrow it further, so the score keeps rising', () => {
  assert.ok(evidenceScore(withExperiment(2000, 140), torn) > evidenceScore(withExperiment(200, 14), torn))
})
test('testNext ranks by importance (share of swing) x remaining width: a tested assumption drops down the list', () => {
  const before = testNext(kitchen(), torn), after = testNext(withExperiment(50000, 3500), torn)
  assert.equal(before[0].key, 'conversion')
  assert.ok(after.find((t) => t.key === 'conversion').score < before.find((t) => t.key === 'conversion').score)
  assert.notEqual(after[0].key, 'conversion')
  const c = after.find((t) => t.key === 'conversion')
  const total = torn.reduce((s, t) => s + t.swing, 0)
  assert.ok(Math.abs(c.weight - c.swing / total) < 1e-12)
  assert.ok(Math.abs(c.score - c.weight * c.remainingWidth) < 1e-12)
  for (let i = 1; i < before.length; i++) assert.ok(before[i - 1].score >= before[i].score)
})
test('betaBand and betaWidth are deterministic', () => {
  assert.deepEqual(betaBand({ alpha: 2, beta: 48 }), betaBand({ alpha: 2, beta: 48 }))
  assert.ok(betaWidth({ alpha: 20, beta: 480 }) < betaWidth({ alpha: 2, beta: 48 }))
})
