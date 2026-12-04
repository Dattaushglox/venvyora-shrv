import test from 'node:test'
import assert from 'node:assert/strict'
import { analyse } from '../index.js'
import { handle } from '../worker.js'
import { CLASSES } from '../classify.js'
import { d2c, kitchen } from './helpers.js'

const fast = { runs: 800, tornadoRuns: 250, capitalRuns: 250 }
let cached
const full = () => (cached ??= analyse(kitchen(), fast))

test('analyse returns everything the screens need', () => {
  const a = full()
  for (const k of ['summary', 'causes', 'mainRisk', 'class', 'advice', 'evidenceScore', 'tornado', 'testNext', 'scenarios', 'strategies', 'capitalNeeded', 'diagnostics', 'confidence', 'narrative']) assert.ok(k in a, k)
  assert.ok(CLASSES.includes(a.class))
  assert.ok(a.evidenceScore >= 0 && a.evidenceScore <= 100)
  assert.deepEqual(Object.keys(a.scenarios), ['downturn', 'base', 'boom'])
  assert.equal(a.strategies.rows.length, 6)
  assert.ok(a.testNext.length > 0 && a.tornado.length > 0)
  assert.ok(a.capitalNeeded.steps <= 15)
})
test('the summary never carries the raw per-run data', () => {
  const a = full()
  assert.equal('failed' in a.summary, false)
  assert.equal('medianActive' in a.summary, false)
  assert.ok(JSON.stringify(a).length < 600_000, 'small enough to post from a worker')
})
test('the same model and seed give identical output', () => {
  const norm = (x) => JSON.stringify(x, (k, v) => (k === 'ms' ? 0 : v))
  assert.equal(norm(analyse(d2c(), { ...fast, seed: 3 })), norm(analyse(d2c(), { ...fast, seed: 3 })))
})
test('the model is validated first: a model missing a required key is refused', () => {
  const bad = JSON.parse(JSON.stringify(kitchen()))
  bad.assumptions = bad.assumptions.filter((a) => a.key !== 'churn')
  assert.throws(() => analyse(bad, fast), /churn/)
})
test('the fast path (include: []) runs only the main simulation, failure causes and diagnostics', () => {
  const a = analyse(kitchen(), { runs: 500, include: [] })
  assert.equal(a.class, null)
  assert.deepEqual(a.tornado, [])
  assert.equal(a.scenarios, null)
  assert.equal(a.strategies, null)
  assert.ok(a.summary.survival >= 0 && a.causes)
})
test('survival is defined once, at month 24, everywhere', () => {
  const a = full()
  assert.equal(a.summary.survivalMonth, 24)
  assert.equal(a.scenarios.base.survival, a.summary.survival)
})
test('the worker handler returns the summary, or a readable error', () => {
  const ok = handle({ id: 4, model: kitchen(), opts: { runs: 300, include: [] } })
  assert.equal(ok.ok, true)
  assert.equal(ok.id, 4)
  assert.ok(ok.result.summary)
  const bad = handle({ id: 5, model: { nope: 1 }, opts: {} })
  assert.equal(bad.ok, false)
  assert.equal(bad.id, 5)
  assert.ok(bad.error.length > 0)
  assert.equal(handle(undefined).ok, false)
})
