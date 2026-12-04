import test from 'node:test'
import assert from 'node:assert/strict'
import { SHOCKS, firedShocks, fundingDelay, modifiersAt, priceWarFactor } from '../shocks.js'
import { SCENARIOS, scenarioOf } from '../scenarios.js'
import { monteCarlo } from '../montecarlo.js'
import { kitchen, d2c } from './helpers.js'

const mods = (t, shocks, sc = 'base', model = kitchen()) => modifiersAt(t, shocks, sc, { model, aov: 280 })

test('each shock starts in its month and not before', () => {
  assert.deepEqual([SHOCKS.priceWar.from, SHOCKS.supplyCost.from, SHOCKS.adCosts.from, SHOCKS.commissionRise.from], [6, 4, 3, 6])
  assert.equal(mods(5, ['priceWar']).churnAdd, 0)
  assert.equal(mods(6, ['priceWar']).churnAdd, 0.03)
  assert.equal(mods(3, ['supplyCost']).varMult, 1)
  assert.equal(mods(4, ['supplyCost']).varMult, 1.3)
  assert.equal(mods(2, ['adCosts']).cpvMult, 1)
  assert.equal(mods(3, ['adCosts']).cpvMult, 2)
  assert.equal(mods(6, ['commissionRise']).commissionAdd, 0.05)
  assert.equal(mods(1, []).aovMult, 1)
})
test('price war: AOV -15% by default; with a rival price it matches the cheapest rival, never cutting past half', () => {
  assert.equal(priceWarFactor({ competitors: [] }, 280), 0.85)
  assert.ok(Math.abs(priceWarFactor({ competitors: [{ price: 190 }, { price: 250 }] }, 280) - 190 / 280) < 1e-12)
  assert.equal(priceWarFactor({ competitors: [{ price: 20 }] }, 280), 0.5)
  assert.equal(priceWarFactor({ competitors: [{ price: 400 }] }, 280), 0.85) // rivals pricier: still -15%
})
test('funding delay: +6 months from the shock and from the Downturn scenario, stacking', () => {
  assert.equal(fundingDelay([], 'base'), 0)
  assert.equal(fundingDelay(['fundingDelay'], 'base'), 6)
  assert.equal(fundingDelay([], 'downturn'), 6)
  assert.equal(fundingDelay(['fundingDelay'], 'downturn'), 12)
})
test('scenarios: Downturn -25% demand, +40% CAC, +15% supply; Boom +20% demand, -15% CAC; Base changes nothing', () => {
  assert.deepEqual([SCENARIOS.downturn.demand, SCENARIOS.downturn.cac, SCENARIOS.downturn.supply], [0.75, 1.4, 1.15])
  assert.deepEqual([SCENARIOS.boom.demand, SCENARIOS.boom.cac, SCENARIOS.boom.supply], [1.2, 0.85, 1])
  assert.deepEqual([SCENARIOS.base.demand, SCENARIOS.base.cac, SCENARIOS.base.supply, SCENARIOS.base.fundingDelay], [1, 1, 1, 0])
  assert.equal(scenarioOf('nope'), SCENARIOS.base)
  assert.equal(mods(1, [], 'downturn').demandMult, 0.75)
})
test('firedShocks lists only shocks that start inside the horizon', () => {
  assert.deepEqual(firedShocks(['priceWar', 'adCosts'], 36), ['priceWar', 'adCosts'])
  assert.deepEqual(firedShocks(['priceWar', 'adCosts'], 5), ['adCosts'])
  assert.deepEqual(firedShocks(['nope'], 36), [])
})
test('on the same seeds, survival in Downturn < Base < Boom', () => {
  for (const m of [kitchen(), d2c()]) {
    const s = (scenario) => monteCarlo(m, { runs: 1500, scenario }).survival
    assert.ok(s('downturn') < s('base'), 'downturn < base')
    assert.ok(s('base') < s('boom'), 'base < boom')
  }
})
test('every shock lowers survival or leaves it equal', () => {
  const m = kitchen()
  const base = monteCarlo({ ...m, capital: { ...m.capital, funding: [{ amount: 500000, month: 5 }] } }, { runs: 1500 }).survival
  for (const id of Object.keys(SHOCKS).filter((x) => SHOCKS[x].tone === 'down')) { // festive and viral help
    const s = monteCarlo({ ...m, capital: { ...m.capital, funding: [{ amount: 500000, month: 5 }] } }, { runs: 1500, shocks: [id] }).survival
    assert.ok(s <= base + 1e-12, `${id}: ${s} vs ${base}`)
  }
  assert.ok(monteCarlo(m, { runs: 1500, shocks: ['festive'] }).survival >= monteCarlo(m, { runs: 1500 }).survival - 1e-12)
})

test('slump and festive are windows: x 0.7 in months 8 to 13, x 1.25 in months 10 and 11, both together x 0.875', () => {
  const u = (t, s) => mods(t, s).unitsMult
  assert.deepEqual([7, 8, 13, 14].map((t) => u(t, ['slump'])), [1, 0.7, 0.7, 1])
  assert.deepEqual([9, 10, 11, 12].map((t) => u(t, ['festive'])), [1, 1.25, 1.25, 1])
  assert.equal(u(10, ['slump', 'festive']), 0.875)
  assert.equal(mods(8, ['slump']).demandMult, 0.7)
  assert.deepEqual(firedShocks(['slump', 'festive'], 36), ['slump', 'festive'])
})
test('a slump lowers survival or leaves it equal', () => {
  const m = kitchen()
  const base = monteCarlo(m, { runs: 1000 }).survival
  assert.ok(monteCarlo(m, { runs: 1000, shocks: ['slump'] }).survival <= base + 1e-12)
})

test('four more demand shocks, each a window with its own demand and order factors', () => {
  const d = (t, s) => mods(t, s).demandMult, u = (t, s) => mods(t, s).unitsMult
  assert.deepEqual([5, 6, 7, 8].map((t) => d(t, ['viral'])), [1, 2, 2, 1])
  assert.deepEqual([8, 9, 36].map((t) => d(t, ['rivalEntry'])), [1, 0.8, 0.8]) // permanent from month 9
  assert.deepEqual([11, 12, 23, 24].map((t) => d(t, ['squeeze'])), [1, 0.8, 0.8, 1])
  assert.deepEqual([11, 12, 23, 24].map((t) => u(t, ['squeeze'])), [1, 0.85, 0.85, 1])
  assert.deepEqual([4, 5, 7, 8].map((t) => d(t, ['channelLoss'])), [1, 0.25, 0.25, 1])
  assert.deepEqual([4, 5, 7, 8].map((t) => u(t, ['channelLoss'])), [1, 0.5, 0.5, 1])
  assert.equal(mods(6, ['viral']).unitsMult, 1, 'a viral moment brings new buyers, it does not make old ones order more')
  assert.equal(d(12, ['rivalEntry', 'squeeze']), 0.8 * 0.8, 'shocks stack')
  for (const s of Object.values(SHOCKS)) assert.ok(['up', 'down'].includes(s.tone), `${s.id} has a tone`)
})
test('every downside shock lowers survival or leaves it equal; every upside one raises it or leaves it equal', () => {
  for (const m of [kitchen(), d2c()]) {
    const base = monteCarlo(m, { runs: 1000 }).survival
    for (const s of Object.values(SHOCKS)) {
      const x = monteCarlo(m, { runs: 1000, shocks: [s.id] }).survival
      if (s.tone === 'down') assert.ok(x <= base + 1e-12, `${s.id}: ${x} vs ${base}`)
      else assert.ok(x >= base - 1e-12, `${s.id}: ${x} vs ${base}`)
    }
  }
})
test('the new demand shocks actually move survival on a marketing-bound business', () => {
  const m = kitchen(), base = monteCarlo(m, { runs: 1000 }).survival
  for (const id of ['rivalEntry', 'squeeze', 'channelLoss']) assert.ok(monteCarlo(m, { runs: 1000, shocks: [id] }).survival < base, `${id} lowers survival`)
  assert.ok(monteCarlo(m, { runs: 1000, shocks: ['viral'] }).survival > base, 'viral raises survival')
})
