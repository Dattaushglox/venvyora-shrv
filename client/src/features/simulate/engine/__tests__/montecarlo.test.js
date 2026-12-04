import test from 'node:test'
import assert from 'node:assert/strict'
import { monteCarlo, drawAll } from '../montecarlo.js'
import { kitchen, d2c } from './helpers.js'

const stable = (r) => JSON.stringify({ ...r, ms: 0 })

test('the same seed gives deep-equal output; another seed differs', () => {
  const m = kitchen()
  assert.equal(stable(monteCarlo(m, { runs: 800, seed: 7 })), stable(monteCarlo(m, { runs: 800, seed: 7 })))
  assert.notEqual(stable(monteCarlo(m, { runs: 800, seed: 7 })), stable(monteCarlo(m, { runs: 800, seed: 8 })))
})
test('survival falls when capital is halved', () => {
  const m = kitchen()
  const half = { ...m, capital: { ...m.capital, founderCash: m.capital.founderCash / 2 } }
  assert.ok(monteCarlo(half, { runs: 800 }).survival < monteCarlo(m, { runs: 800 }).survival)
})
test('5,000 runs finish in under 2 seconds (time logged)', () => {
  const t0 = Date.now()
  const r = monteCarlo(kitchen(), { runs: 5000 })
  const ms = Date.now() - t0
  console.log(`      5,000 runs x 36 months: ${ms} ms (engine reports ${r.ms} ms)`)
  assert.ok(ms < 2000, `took ${ms} ms`)
})
test('survival is one definition: not failed through month 24, and equals the curve at month 24', () => {
  const r = monteCarlo(kitchen(), { runs: 1000 })
  assert.equal(r.survivalMonth, 24)
  assert.equal(r.survival, r.survivalCurve[23])
  assert.equal(r.survivalCurve.length, 36)
  for (let i = 1; i < 36; i++) assert.ok(r.survivalCurve[i] <= r.survivalCurve[i - 1])
})
test('bands are ordered, and shaped as promised', () => {
  const r = monteCarlo(d2c(), { runs: 1000 })
  for (const k of ['cash', 'revenue', 'profit']) {
    assert.equal(r.bands[k].length, 36)
    for (const b of r.bands[k]) assert.ok(b.p10 <= b.p50 && b.p50 <= b.p90)
  }
  for (const k of ['runway', 'cashNeeded']) assert.ok(r[k].p10 <= r[k].p50 && r[k].p50 <= r[k].p90)
  assert.equal(r.burn.length, 36)
  for (const k of ['best', 'realistic', 'worst']) {
    assert.equal(r.pnl[k].length, 36)
    assert.deepEqual(Object.keys(r.pnl[k][0]), ['m', 'revenue', 'variable', 'fixed', 'marketing', 'profit', 'cash'])
  }
  assert.ok(r.pnl.best[23].cash >= r.pnl.realistic[23].cash && r.pnl.realistic[23].cash >= r.pnl.worst[23].cash)
})
test('break-even distribution, bottlenecks and failed summaries add up', () => {
  const r = monteCarlo(kitchen(), { runs: 1000 })
  const total = r.breakEven.distribution.reduce((s, d) => s + d.share, 0) + r.breakEven.neverShare
  assert.ok(Math.abs(total - 1) < 1e-9)
  const b = r.bottlenecks
  assert.ok(Math.abs(b.capacity + b.marketing + b.cash + b.none - 1) < 1e-9)
  assert.equal(r.failed.length, Math.round((1 - r.survivalCurve[35]) * 1000))
  assert.equal(typeof r.defaultAlive, 'boolean')
  assert.equal(r.medianActive.length, 36)
})
test('pins override an assumption but keep the other draws aligned (common random numbers)', () => {
  const m = kitchen()
  const lo = monteCarlo(m, { runs: 600, pins: { conversion: 0.02 } }), hi = monteCarlo(m, { runs: 600, pins: { conversion: 0.07 } })
  assert.ok(hi.survival >= lo.survival)
  const a = drawAll(m, 7, 3, {}, null), b = drawAll(m, 7, 3, {}, { conversion: 0.5 })
  assert.equal(b.conversion, 0.5)
  for (const k of Object.keys(a)) if (k !== 'conversion') assert.equal(a[k], b[k])
})
test('logged experiments narrow a rate assumption without breaking determinism', () => {
  const m = { ...kitchen(), experiments: [{ assumption: 'conversion', n: 200, k: 14 }] }
  const spread = (model) => { const xs = Array.from({ length: 500 }, (_, i) => drawAll(model, 7, i, model === m ? posts(m) : {}, null).conversion).sort((x, y) => x - y); return xs[450] - xs[50] }
  assert.ok(spread(m) < spread(kitchen()))
  assert.equal(stable(monteCarlo(m, { runs: 400 })), stable(monteCarlo(m, { runs: 400 })))
})
import { posteriors as posts } from '../bayes.js'
