import test from 'node:test'
import assert from 'node:assert/strict'
import { demandAt, demandMultiplier, panelFromAnswers, trialShareOf, vanWestendorp, willingAt } from '../vanwestendorp.js'

/*
 * Small dataset worked by hand: four identical respondents, too cheap 50, cheap 80, expensive 120, too expensive 160.
 * "Too cheap" is 100% up to 50, then 0.  "Not cheap" is 0 up to 80, then 100%.  They share 0 between 50 and 80, so PMC is the middle of that stretch: 65.
 * "Too expensive" is 0 below 160; "not expensive" is 100% below 120, then 0: they share 0 between 120 and 160, so PME is 140.
 * Too cheap and too expensive both sit at 0 between 50 and 160: OPP is 105.   Cheap and expensive both 0 between 80 and 120: IPP is 100.
 */
const ans = (n = 4) => Array.from({ length: n }, () => ({ tooCheap: 50, cheap: 80, expensive: 120, tooExpensive: 160 }))
const GRID_STEP = (160 * 1.05 - 50 * 0.9) / 80

test('the crossing points match the hand calculation (within one grid step)', () => {
  const v = vanWestendorp(ans())
  assert.ok(Math.abs(v.pmc - 65) <= GRID_STEP, `PMC ${v.pmc}`)
  assert.ok(Math.abs(v.pme - 140) <= GRID_STEP, `PME ${v.pme}`)
  assert.ok(Math.abs(v.opp - 105) <= GRID_STEP, `OPP ${v.opp}`)
  assert.ok(Math.abs(v.ipp - 100) <= GRID_STEP, `IPP ${v.ipp}`)
  assert.ok(v.pmc < v.opp && v.opp < v.pme)
})
test('demand multiplier by hand: willing up to "expensive", falling to none at "too expensive"', () => {
  assert.equal(willingAt(ans(), 100), 1)
  assert.equal(willingAt(ans(), 140), 0.5) // (160 - 140) / (160 - 120)
  assert.equal(willingAt(ans(), 170), 0)
  assert.equal(demandMultiplier(ans(), 140, 100), 0.5)
  assert.equal(demandMultiplier(ans(), 100, 100), 1)
  assert.equal(demandMultiplier(ans(), 100, 170), 1) // nobody willing at the founder's price: no information, no change
})
test('trial share is buy rate x 0.5, and x 0.3 for B2B SaaS', () => {
  assert.equal(trialShareOf(0.8, 'local_b2c'), 0.4)
  assert.equal(trialShareOf(0.8, 'd2c'), 0.4)
  assert.ok(Math.abs(trialShareOf(0.8, 'b2b_saas') - 0.24) < 1e-12)
})
test('panelFromAnswers builds the BusinessModel panel block: an ordered range and a falling demand curve', () => {
  const p = panelFromAnswers(ans(10), { founderPrice: 100, buyRate: 0.6, template: 'local_b2c' })
  assert.equal(p.status, 'ok')
  assert.ok(p.low < p.optimal && p.optimal < p.high)
  assert.equal(p.trialShare, 0.3)
  assert.equal(p.demandMultipliers.length, 11)
  assert.equal(p.demandMultipliers.find((d) => d.price === 100).multiplier, 1)
  for (let i = 1; i < 11; i++) assert.ok(p.demandMultipliers[i].multiplier <= p.demandMultipliers[i - 1].multiplier)
})
test('vanWestendorp refuses an empty panel', () => assert.throws(() => vanWestendorp([])))
test('demandAt: the panel curve is interpolated; without a panel it is constant elasticity', () => {
  const panel = { status: 'ok', demandMultipliers: [{ price: 100, multiplier: 1 }, { price: 200, multiplier: 0.5 }] }
  assert.equal(demandAt(panel, 1.5, 1, 150), 0.75)
  assert.equal(demandAt(panel, 1.5, 1, 50), 1) // clamped below
  assert.equal(demandAt(panel, 1.5, 1, 500), 0.5) // clamped above
  assert.ok(Math.abs(demandAt(undefined, 1.5, 1.2, 120) - 1.2 ** -1.5) < 1e-12)
  assert.equal(demandAt({ status: 'skipped' }, 1.5, 1, 100), 1)
})
