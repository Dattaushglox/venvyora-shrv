// The two verdicts: outcome class for the founder, Invest / Test first / Pass for the investor, capped by the class.
import test from 'node:test'
import assert from 'node:assert/strict'
import { verdictOf, capVerdict, MAX_INVEST } from '../next.js'

const r = (survival, evidence, defaultAlive) => ({ mc: { survival, defaultAlive, medianBreakEven: 6 }, evidence })

test('outcome class follows the plan: Fragile, Unproven, Viable, Resilient, with no gaps', () => {
  assert.equal(verdictOf(r(0.39, 90, true)).id, 'Fragile')
  assert.equal(verdictOf(r(0.69, 29, true)).id, 'Unproven')
  assert.equal(verdictOf(r(0.95, 10, true)).id, 'Unproven') // high survival on guesses is never Viable
  assert.equal(verdictOf(r(0.6, 45, true)).id, 'Viable')
  assert.equal(verdictOf(r(0.8, 45, false)).id, 'Viable')
  assert.equal(verdictOf(r(0.8, 45, true)).id, 'Resilient')
})
test('the investment call never beats the class: Resilient allows Invest, Viable or Unproven Test first, Fragile Pass', () => {
  assert.deepEqual(MAX_INVEST, { Fragile: 'Pass', Unproven: 'Test first', Viable: 'Test first', Resilient: 'Invest' })
  assert.equal(capVerdict('Invest', 'Resilient'), 'Invest')
  assert.equal(capVerdict('Invest', 'Viable'), 'Test first')
  assert.equal(capVerdict('Invest', 'Fragile'), 'Pass')
  assert.equal(capVerdict('Pass', 'Resilient'), 'Pass') // a downgrade is always allowed
  assert.equal(capVerdict('Maybe', 'Unproven'), 'Test first') // unknown words become the ceiling
})
