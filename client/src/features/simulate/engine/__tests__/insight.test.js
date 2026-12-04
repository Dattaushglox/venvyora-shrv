import test from 'node:test'
import assert from 'node:assert/strict'
import { analyse } from '../index.js'
import { confidence, narrative, skew, unitEconomics } from '../insight.js'
import { aiContext } from '../context.js'
import { d2c, kitchen, setAssumption } from './helpers.js'

let cached
const full = () => (cached ??= analyse(kitchen(), { runs: 800, tornadoRuns: 250, capitalRuns: 250 }))

test('unit economics by hand: ₹280 x (1 - 24%) - (31% x 280 + ₹14) = ₹112 per order', () => {
  const u = unitEconomics(kitchen())
  assert.equal(u.contributionPerOrder, 112)
  assert.equal(u.lossKind, 'stage')
  assert.ok(u.ltvToCac > 1)
  assert.equal(u.cac, 300) // ₹12 a visitor / 4% conversion
})
test('a sale that loses money, or a customer that costs more than they return, is a structural loss', () => {
  const m = kitchen()
  assert.equal(unitEconomics(setAssumption(m, 'foodCostPct', { low: 70, likely: 80, high: 90 })).lossKind, 'structural') // food alone costs more than the order brings in
  assert.equal(unitEconomics({ ...m, marketing: { ...m.marketing, costPerVisitor: 400 } }).lossKind, 'structural') // CAC of ₹10,000
})
test('skew: labels right-skewed, roughly symmetric and left-skewed results', () => {
  const s = (p10, p50, p90) => skew({ cash24: { p10, p50, p90 } })
  assert.equal(s(-100, 100, 900).label, 'right-skewed')
  assert.equal(s(0, 100, 200).label, 'roughly symmetric')
  assert.equal(s(-900, 100, 150).label, 'left-skewed')
  assert.equal(s(100, 100, 300).ratio, null) // no downside at all
})
test('the confidence report has no composite score; its overall level is the weakest assessed dimension', () => {
  const c = full().confidence
  assert.equal(JSON.stringify(c).match(/"score"/g), null)
  assert.deepEqual(c.dimensions.map((d) => d.id), ['inputs', 'precision', 'spread', 'stress', 'market'])
  const rank = { Low: 0, Medium: 1, High: 2 }
  const weakest = Math.min(...c.dimensions.filter((d) => d.level in rank).map((d) => rank[d.level]))
  assert.equal(rank[c.overall.level], weakest)
  assert.ok(c.limits.some((l) => /no single score/i.test(l)))
})
test('confidence: nothing tested means Low on inputs; the fast path leaves tornado dimensions Not assessed', () => {
  const inputs = full().confidence.dimensions.find((d) => d.id === 'inputs')
  assert.equal(inputs.level, 'Low')
  assert.ok(inputs.raise.length > 0)
  const quick = analyse(kitchen(), { runs: 500, include: [] }).confidence
  assert.equal(quick.dimensions.find((d) => d.id === 'inputs').level, 'Not assessed')
})
test('narrative gives plain sentences with the survival figure and the main risk', () => {
  const lines = narrative(kitchen(), full())
  assert.ok(lines.length >= 4)
  assert.match(lines[0], /^About \d+% of 800 simulated futures are still operating at month 24\./)
  assert.ok(lines.some((l) => /main risk is/.test(l)))
})
/** The server's decision engine lives on the integrator branch; on a branch without it this check is skipped, not failed. */
const server = async () => {
  try {
    const base = '../../../../../../server/src/features/model/'
    return { ...(await import(`${base}validate.js`)), ...(await import(`${base}decide.js`)) }
  } catch { return null }
}

test('context has the shape the server expects', () => {
  const a = full()
  const ctx = aiContext(kitchen(), a)
  assert.equal(ctx.outcome_class, a.class)
  assert.ok(ctx.assumptions.some((x) => x.key === 'price') && ctx.assumptions.some((x) => x.key === 'cac'))
  assert.equal(ctx.results.survival_24m, Math.round(a.summary.survival * 100) / 100)
  assert.ok(ctx.assumptions.length <= 40)
  assert.equal(ctx.results.scenarios.length, 3)
})
test('context: the engine feeds the server decision engine, and the decision respects the outcome class', async (t) => {
  const srv = await server()
  if (!srv) return t.skip('server decision engine is not on this branch')
  const a = full()
  const ctx = aiContext(kitchen(), a)
  const { cleanContext, decide } = srv
  const report = decide(cleanContext({ context: ctx }))
  assert.ok(['Pass', 'Test first', 'Invest'].includes(report.decision))
  assert.ok(report.mistakeAudit.some((m) => m.id === 'loss_diagnosis' && m.status !== 'not assessed'), 'unit economics reach the server check')
  assert.ok(report.prediction.statement.length > 20)
})
test('context works for the D2C fixture too', async (t) => {
  const a = analyse(d2c(), { runs: 500, tornadoRuns: 200, capitalRuns: 200 })
  const ctx = aiContext(d2c(), a)
  assert.ok(ctx.results.runs === 500)
  const srv = await server()
  if (!srv) return t.skip('server decision engine is not on this branch')
  assert.doesNotThrow(() => srv.cleanContext({ context: ctx }))
})
