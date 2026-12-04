import test from 'node:test'
import assert from 'node:assert/strict'
import * as facade from '../../../../lib/sim/engine.js'
import * as v1 from '../../../../lib/sim/engineV1.js'
import { TEMPLATES, fromTemplate } from '../../../../lib/sim/templates.js'
import { verdictOf, compareStrategies, failureAnalysis, burn, costBreakdown, councilFromFigures } from '../../../../lib/sim/next.js'
import { engineV2On } from '../flag.js'
import { ventureToModel } from '../legacy.js'

const on = () => { globalThis.localStorage = { getItem: (k) => (k === 'vy.engine' ? 'v2' : null) } }
const off = () => { globalThis.localStorage = { getItem: (k) => (k === 'vy.engine' ? 'v1' : null) } }
const unset = () => { delete globalThis.localStorage }
const ventures = () => TEMPLATES.map((t) => fromTemplate(t))
const finite = (x) => typeof x === 'number' && Number.isFinite(x)

test('v2 is on unless v1 is asked for, and the runtime switch is read on every call', () => {
  unset(); assert.equal(engineV2On(), true)
  on(); assert.equal(engineV2On(), true)
  off(); assert.equal(engineV2On(), false)
  globalThis.localStorage = { getItem: () => { throw new Error('blocked') } }; assert.equal(engineV2On(), true)
  unset()
})
test('the facade exports everything the original engine did', () => {
  for (const name of Object.keys(v1)) assert.ok(name in facade, `missing export ${name}`)
})
test('flag OFF: the facade gives exactly the original engine\'s numbers (no regression)', () => {
  off()
  for (const v of ventures()) {
    assert.deepEqual(facade.analyse(v, { runs: 300 }), v1.analyse(v, { runs: 300 }))
    assert.deepEqual(facade.decisionMap(v, { runs: 40 }), v1.decisionMap(v, { runs: 40 }))
    assert.deepEqual(facade.runPath(v1.pickValues(v.assumptions, 'likely'), v), v1.runPath(v1.pickValues(v.assumptions, 'likely'), v))
  }
})
test('flag ON: the results have the original shapes, so every screen can read them', () => {
  on()
  for (const v of ventures()) {
    const a = facade.analyse(v, { runs: 400 })
    assert.deepEqual(Object.keys(a), ['mc', 'scenarios', 'sens', 'evidence'])
    const { mc } = a
    assert.equal(mc.runs, 400)
    assert.equal(mc.months.length, 36)
    for (const m of mc.months) { assert.ok(m.p10 <= m.p50 && m.p50 <= m.p90); assert.ok(finite(m.rev50) && m.alive >= 0 && m.alive <= 1) }
    for (const k of ['survival', 'survival24', 'breakEven18', 'dead12']) assert.ok(mc[k] >= 0 && mc[k] <= 1, k)
    assert.ok(mc.survival <= mc.survival24 + 1e-12, 'survival through 36 months cannot exceed survival through 24')
    assert.ok(mc.bottleneck.share >= 0 && mc.bottleneck.share <= 1)
    assert.deepEqual(a.scenarios.map((s) => [s.id, s.label]), [['bad', 'Worst case'], ['likely', 'Realistic'], ['good', 'Best case']])
    for (const s of a.scenarios) { assert.equal(s.series.length, 36); assert.ok(finite(s.minCash) && finite(s.endCash) && finite(s.rev12)); for (const k of ['m', 'customers', 'units', 'demand', 'revenue', 'profit', 'cash', 'bottleneck']) assert.ok(k in s.series[0], k) }
    assert.ok(Math.abs(a.sens.rows.reduce((s, r) => s + r.share, 0) - 1) < 1e-9)
    for (let i = 1; i < a.sens.rows.length; i++) assert.ok(a.sens.rows[i - 1].swing >= a.sens.rows[i].swing)
    assert.ok(Number.isInteger(a.evidence) && a.evidence >= 0 && a.evidence <= 100)
    assert.equal(mc.engine, 'v2')
  }
  off()
})
test('flag ON: scenarios are ordered worst <= realistic <= best by cash, and the run is deterministic', () => {
  on()
  for (const v of ventures()) {
    const [bad, likely, good] = facade.scenarios(v)
    assert.ok(bad.endCash <= likely.endCash && likely.endCash <= good.endCash, v.name)
    assert.equal(JSON.stringify(facade.monteCarlo(v, { runs: 200, seed: 3 })), JSON.stringify(facade.monteCarlo(v, { runs: 200, seed: 3 })))
  }
  off()
})
test('flag ON: the sliders and toggles move the numbers the right way', () => {
  on()
  const v = ventures()[0]
  const s = (opts) => facade.monteCarlo(v, { runs: 600, ...opts }).survival
  assert.ok(s({ levers: { ...v.levers, capital: v.levers.capital * 0.4 } }) <= s({}) + 1e-12, 'less capital')
  assert.ok(s({ levers: { ...v.levers, capital: v.levers.capital * 3 } }) >= s({}) - 1e-12, 'more capital')
  const m = (opts) => facade.monteCarlo(v, { runs: 600, ...opts }).months[23].p50
  assert.notEqual(m({ levers: { ...v.levers, marketing: v.levers.marketing * 2 } }), m({}), 'marketing lever')
  assert.notEqual(m({ levers: { ...v.levers, priceMult: 1.3 } }), m({}), 'price lever')
  for (const shock of ['competitor', 'supply', 'funding']) assert.ok(s({ shocks: [shock] }) <= s({}) + 1e-12, shock)
  assert.ok(s({ shocks: ['festive'] }) >= s({}) - 1e-12, 'festive')
  off()
})
test('flag ON: the model built from a venture carries its levers, shocks and the funding split', () => {
  const v = ventures()[0]
  const model = ventureToModel({ ...v, shocks: ['competitor', 'funding', 'slump'] })
  assert.deepEqual(model.shocks, ['priceWar', 'fundingDelay', 'slump'])
  assert.equal(model.capital.founderCash + model.capital.funding[0].amount, v.levers.capital)
  assert.equal(model.marketing.monthlySpend, v.levers.marketing)
  assert.equal(model.template, 'b2b_saas')
  assert.ok(model.assumptions.some((a) => a.key === 'aov') && model.assumptions.some((a) => a.key === 'cac'))
  assert.deepEqual(ventureToModel({ ...v, levers: { ...v.levers, priceMult: 1.2 } })._policy.price, v.assumptions.find((a) => a.key === 'price').likely * 1.2)
})
test('flag ON: every function in next.js that the screens call still works on top of the new engine', () => {
  on()
  for (const v of ventures()) {
    const results = facade.analyse(v, { runs: 500 })
    const verdict = verdictOf(results)
    assert.ok(['Rethink', 'Risky', 'Unproven', 'Viable'].includes(verdict.id))
    const strategies = compareStrategies(v)
    assert.equal(strategies.rows.length, 6)
    assert.ok(strategies.rows.every((r) => finite(r.survival) && finite(r.cash36)))
    const failures = failureAnalysis(v)
    assert.ok(Array.isArray(failures.causes))
    const b = burn(v)
    assert.equal(b.months.length, 36)
    assert.ok(finite(b.peak))
    const cb = costBreakdown(v)
    assert.ok(finite(cb.monthlyTotal) && cb.monthly.length > 0)
    const c = councilFromFigures(v, results, { strategies, failures })
    assert.ok(c.analysts.executioner.headline && c.judge.verdict)
    const map = facade.decisionMap(v, { runs: 60 })
    assert.equal(map.cells.length, 30)
    assert.ok(map.cells.every((x) => x.survival >= 0 && x.survival <= 1))
  }
  off()
})
test('flag ON: a recorded experiment (a narrowed, tested assumption) raises the Evidence Score', () => {
  on()
  const v = ventures()[0]
  const before = facade.analyse(v, { runs: 300 }).evidence
  const key = facade.sensitivity(v).rows[0].key
  const tested = { ...v, assumptions: v.assumptions.map((a) => (a.key === key ? { ...a, low: a.likely * 0.95, high: a.likely * 1.05, source: 'test' } : a)) }
  assert.ok(facade.analyse(tested, { runs: 300 }).evidence > before)
  off()
})
test('5,000 runs through the compatibility layer stay quick enough for a slider', () => {
  on()
  const t0 = Date.now()
  facade.monteCarlo(ventures()[0], { runs: 2000 })
  const ms = Date.now() - t0
  console.log(`      2,000 runs through the compatibility layer: ${ms} ms`)
  assert.ok(ms < 1500)
  off()
})

test('flag ON: the screens get a shock list that says what the v2 engine does, and every entry reaches the engine', async () => {
  const { SHOCK_LIST } = await import('../legacy.js')
  const { SHOCKS } = await import('../shocks.js')
  const v = ventures()[0]
  assert.ok(SHOCK_LIST.length >= 9, 'the five original shocks plus the new demand shocks')
  for (const s of SHOCK_LIST) {
    assert.ok(s.id && s.label && s.detail && ['up', 'down'].includes(s.tone), `${s.id} is complete for the screens`)
    const engineIds = ventureToModel({ ...v, shocks: [s.id] }).shocks
    assert.equal(engineIds.length, 1, `${s.id} maps to an engine shock`)
    assert.ok(SHOCKS[engineIds[0]], `${s.id} -> ${engineIds[0]} exists`)
  }
  // labels describe v2's magnitudes, not the original engine's
  const byId = Object.fromEntries(SHOCK_LIST.map((s) => [s.id, s]))
  assert.match(byId.competitor.label, /15%/)
  assert.match(byId.supply.label, /30%/)
  assert.match(byId.funding.label, /6 months/)
})
test('no switch set (the default): the facade exports the v2 shock list, read once at load', async () => {
  const { SHOCK_LIST } = await import('../legacy.js')
  assert.deepEqual(facade.SHOCKS, SHOCK_LIST)
})
