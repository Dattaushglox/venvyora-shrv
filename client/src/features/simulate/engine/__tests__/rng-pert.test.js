import test from 'node:test'
import assert from 'node:assert/strict'
import { mix, rng, subRng } from '../rng.js'
import { beta, gamma, normal, pert } from '../pert.js'

test('rng: the same seed gives the same sequence, values stay in [0, 1)', () => {
  const a = rng(7), b = rng(7)
  for (let i = 0; i < 1000; i++) { const x = a(); assert.equal(x, b()); assert.ok(x >= 0 && x < 1) }
})
test('rng: different seeds give different sequences', () => assert.notEqual(rng(1)(), rng(2)()))
test('mix and subRng: deterministic, and different (run, assumption) pairs get different streams', () => {
  assert.equal(mix(7, 3), mix(7, 3))
  assert.notEqual(mix(7, 3), mix(7, 4))
  assert.equal(subRng(7, 1, 2)(), subRng(7, 1, 2)())
  assert.notEqual(subRng(7, 1, 2)(), subRng(7, 2, 1)())
})
const meanOf = (low, likely, high, n = 10000, seed = 11) => { const r = rng(seed); let s = 0; for (let i = 0; i < n; i++) s += pert(low, likely, high, r); return s / n }
test('pert: the mean of 10,000 draws is within 1% of (low + 4 likely + high) / 6', () => {
  for (const [l, m, h] of [[220, 280, 340], [2, 3, 10], [0.02, 0.04, 0.07], [100, 100.5, 900]]) {
    const expected = (l + 4 * m + h) / 6
    assert.ok(Math.abs(meanOf(l, m, h) - expected) / expected < 0.01, `${l},${m},${h}`)
  }
})
test('pert: every draw stays inside [low, high]', () => {
  const r = rng(3)
  for (let i = 0; i < 10000; i++) { const x = pert(5, 6, 20, r); assert.ok(x >= 5 && x <= 20) }
})
test('pert: the same seed gives the same sequence; low === high returns low', () => {
  const a = rng(5), b = rng(5)
  for (let i = 0; i < 100; i++) assert.equal(pert(1, 2, 3, a), pert(1, 2, 3, b))
  assert.equal(pert(4, 4, 4, rng(1)), 4)
})
test('gamma, beta and normal: sane moments', () => {
  const r = rng(9), n = 20000
  let g = 0, b = 0, z = 0, z2 = 0, g2 = 0
  for (let i = 0; i < n; i++) { g += gamma(3, r); g2 += gamma(0.5, r); b += beta(2, 6, r); const x = normal(r); z += x; z2 += x * x }
  assert.ok(Math.abs(g / n - 3) < 0.1)
  assert.ok(Math.abs(g2 / n - 0.5) < 0.05) // shape below 1 uses the boost
  assert.ok(Math.abs(b / n - 0.25) < 0.01)
  assert.ok(Math.abs(z / n) < 0.03 && Math.abs(z2 / n - 1) < 0.05)
})
