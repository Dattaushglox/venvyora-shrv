import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BusinessModel, REQUIRED_KEYS, SOURCES, TEMPLATES, isRateType } from '../schema.js'

const fixture = (name) => JSON.parse(readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url), 'utf8'))

test('both fixtures pass BusinessModel.parse()', () => {
  for (const f of ['chennai-cloud-kitchen', 'millet-snacks-d2c']) {
    const m = BusinessModel.parse(fixture(f))
    assert.equal(m.horizonMonths, 36)
    assert.ok(m.assumptions.length >= 9)
  }
})
test('a model missing a required key fails, and the error names the key', () => {
  const m = fixture('chennai-cloud-kitchen')
  m.assumptions = m.assumptions.filter((a) => a.key !== 'commission')
  const r = BusinessModel.safeParse(m)
  assert.equal(r.success, false)
  assert.match(JSON.stringify(r.error.issues), /missing required assumption \\"commission\\"/)
})
test('every template defines required keys, and the fixtures carry them all', () => {
  assert.deepEqual(Object.keys(REQUIRED_KEYS).sort(), [...TEMPLATES].sort())
  const kitchen = fixture('chennai-cloud-kitchen').assumptions.map((a) => a.key)
  for (const k of REQUIRED_KEYS.local_b2c) assert.ok(kitchen.includes(k), k)
  const d2c = fixture('millet-snacks-d2c').assumptions.map((a) => a.key)
  for (const k of REQUIRED_KEYS.d2c) assert.ok(d2c.includes(k), k)
})
test('low > likely or likely > high is rejected', () => {
  for (const bad of [{ low: 300, likely: 280, high: 340 }, { low: 220, likely: 350, high: 340 }]) {
    const m = fixture('chennai-cloud-kitchen')
    Object.assign(m.assumptions[0], bad)
    assert.equal(BusinessModel.safeParse(m).success, false)
  }
})
test('source tags are exactly the four of the plan', () => {
  assert.deepEqual(SOURCES, ['evidence', 'your_input', 'benchmark', 'ai_guess'])
  const m = fixture('chennai-cloud-kitchen')
  m.assumptions[0].source = 'guess'
  assert.equal(BusinessModel.safeParse(m).success, false)
})
test('duplicate keys, unknown templates and bad cityTier are rejected', () => {
  const dup = fixture('chennai-cloud-kitchen'); dup.assumptions.push({ ...dup.assumptions[0] })
  assert.equal(BusinessModel.safeParse(dup).success, false)
  assert.equal(BusinessModel.safeParse({ ...fixture('chennai-cloud-kitchen'), template: 'marketplace' }).success, false)
  assert.equal(BusinessModel.safeParse({ ...fixture('chennai-cloud-kitchen'), cityTier: 9 }).success, false)
})
test('experiments must name a rate assumption and k cannot exceed n', () => {
  const ok = fixture('chennai-cloud-kitchen'); ok.experiments = [{ assumption: 'conversion', n: 200, k: 14 }]
  assert.equal(BusinessModel.safeParse(ok).success, true)
  const notRate = fixture('chennai-cloud-kitchen'); notRate.experiments = [{ assumption: 'aov', n: 10, k: 1 }]
  assert.equal(BusinessModel.safeParse(notRate).success, false)
  const tooMany = fixture('chennai-cloud-kitchen'); tooMany.experiments = [{ assumption: 'conversion', n: 10, k: 11 }]
  assert.equal(BusinessModel.safeParse(tooMany).success, false)
  const unknown = fixture('chennai-cloud-kitchen'); unknown.experiments = [{ assumption: 'nope', n: 10, k: 1 }]
  assert.equal(BusinessModel.safeParse(unknown).success, false)
})
test('isRateType is true only for fractions with unit rate', () => {
  assert.equal(isRateType({ unit: 'rate', low: 0.02, high: 0.07 }), true)
  assert.equal(isRateType({ unit: '%', low: 20, high: 30 }), false)
  assert.equal(isRateType({ unit: 'rate', low: -0.1, high: 0.5 }), false)
})
