import test from 'node:test'
import assert from 'node:assert/strict'
import { AUDIT_TONE, LEVEL_TONE, STANCE_TONE, answered, councilToScreen, draftToScreen } from '../adapters.js'

const cached = {
  analysts: {
    executioner: { headline: 'cached ex', points: ['a'], assumption: 'cac' },
    microscope: { headline: 'cached mic', points: ['b'] },
    forge: { headline: 'cached forge', points: ['c'] },
    pricing: { headline: 'cached pricing', points: ['d'], prices: [{ mult: 1, label: 'Current', price: 229 }] },
  },
  judge: { verdict: 'Test first', memo: 'cached memo', conditions: ['x'] },
}
const vote = { stance: 'Test first', confidence: 'Medium', reasons: ['r'], receipts: [] }
const data = () => ({
  council: {
    status: { executioner: 'ok', customer: 'ok', positioning: 'ok', pricing: 'ok' },
    executioner: { riskiestAssumption: 'cac', killTest: 'Run an ad test.', killLine: 'CAC above 400.', flaws: [{ flaw: 'No tested CAC', kind: 'fixable', fix: 'test' }, { flaw: 'Rent too high', kind: 'fatal', fix: 'none' }], verdict: 'CAC decides this.', finding: 'It drives 40%.', vote },
    customer: { profiles: [{ id: 'late_shift_it_t1', weight: 0.7, job: 'Quick lunch', alternative: 'canteen', trigger: 'deadline' }], verdict: 'Office workers buy.', finding: 'Two profiles matter.', vote },
    positioning: { realAlternative: 'Chains', bindingConstraint: 'Delivery speed decides.', adjacentSurfaces: [{ surface: 'Office catering', why: 'bulk', evidenceNeeded: 'trials' }], verdict: 'Chains are the rival.', finding: 'EatFit is closest.', vote },
    pricing: { penetration: 199, value: 249, premium: 329, attacks: ['EatFit cuts to 199'], verdict: 'Price untested.', finding: 'Nobody paid 229.', vote },
  },
  competitors: [{ name: 'EatFit', price: 280, weakness: 'Price' }],
  committee: { verdict: 'Invest', memo: 'Memo text.', conditions: ['Test CAC.'] },
})

test('a full response becomes the Council screen shape, with the AI marked', () => {
  const s = councilToScreen(data(), cached, 229)
  assert.deepEqual(Object.keys(s.analysts), ['executioner', 'microscope', 'forge', 'pricing'])
  assert.equal(s.analysts.executioner.headline, 'CAC decides this.')
  assert.equal(s.analysts.executioner.assumption, 'cac')
  assert.ok(s.analysts.executioner.points.some((p) => /^Fatal: Rent too high/.test(p)))
  assert.ok(s.analysts.executioner.points.some((p) => /^Fixable: No tested CAC/.test(p)))
  assert.ok(s.analysts.executioner.points.length <= 5)
  assert.match(s.analysts.microscope.points[1], /^Late shift it t1: Quick lunch/)
  assert.ok(s.analysts.forge.points.some((p) => /^Binding constraint: Delivery speed/.test(p)))
  assert.ok(s.analysts.forge.points.some((p) => /Possible second act \(unproven\): Office catering/.test(p)))
  assert.deepEqual(s.analysts.forge.competitors, [{ name: 'EatFit', note: 'Price (about ₹280)' }])
  assert.ok(Object.values(s.analysts).every((a) => a.fromAI && a.vote))
})
test('the pricing agent proposes prices; the screen gets multipliers of the base price for the engine to test', () => {
  const p = councilToScreen(data(), cached, 229).analysts.pricing
  assert.deepEqual(p.prices.map((x) => x.label), ['Penetration', 'Value', 'Premium'])
  assert.deepEqual(p.prices.map((x) => x.price), [199, 249, 329])
  assert.ok(Math.abs(p.prices[1].mult - 249 / 229) < 1e-12)
})
test('the committee verdict stays on the investment scale (Invest / Test first / Pass); the screen caps it with the outcome class', () => {
  const d = data()
  assert.equal(councilToScreen(d, cached, 229).judge.verdict, 'Invest')
  d.committee.verdict = 'Pass'
  assert.equal(councilToScreen(d, cached, 229).judge.verdict, 'Pass')
  assert.equal(councilToScreen(d, cached, 229).judge.memo, 'Memo text.')
})
test('a skipped agent keeps the screen\'s own figure-based version, so the screen is never half empty', () => {
  const d = data()
  d.council.status.positioning = 'skipped'; delete d.council.positioning
  d.council.status.pricing = 'skipped'; delete d.council.pricing
  delete d.committee
  const s = councilToScreen(d, cached, 229)
  assert.equal(s.analysts.forge, cached.analysts.forge)
  assert.equal(s.analysts.pricing, cached.analysts.pricing)
  assert.equal(s.judge, cached.judge)
  assert.equal(s.analysts.executioner.fromAI, true)
})
test('no usable base price keeps the cached pricing instead of dividing by zero', () => {
  assert.equal(councilToScreen(data(), cached, 0).analysts.pricing, cached.analysts.pricing)
})
test('answered counts the analysts and the committee', () => {
  assert.deepEqual(answered(data()), { analysts: 4, judge: true })
  const d = data(); d.council.status.positioning = 'skipped'; d.council.status.pricing = 'skipped'; delete d.committee
  assert.deepEqual(answered(d), { analysts: 2, judge: false })
  assert.deepEqual(answered(undefined), { analysts: 0, judge: false })
})
test('the Idea screen draft: sources become the screen tags and benchmark flags stay in the note', () => {
  const d = draftToScreen({
    name: 'Millet bowls', oneLiner: 'Healthy bowls', unit: 'order',
    assumptions: [{ key: 'platformFee', low: 0.2, likely: 0.25, high: 0.3, source: 'benchmark', note: 'aggregator', flag: 'clamped to benchmark', ref: 'x' }, { key: 'cac', low: 100, likely: 200, high: 400, source: 'ai_guess', note: 'ads' }],
    competitors: [{ name: 'EatFit', note: '' }], caveats: ['guess'],
  })
  assert.equal(d.one_liner, 'Healthy bowls')
  assert.deepEqual(d.assumptions.map((a) => a.source), ['benchmark', 'ai'])
  assert.equal(d.assumptions[0].note, 'aggregator · clamped to benchmark')
  assert.equal(d.competitors[0].note, 'AI guess, please confirm')
  assert.equal(draftToScreen(null), null)
})
test('the Idea screen draft: a number the founder wrote becomes their own (user), with their words; links and questions pass through', () => {
  const d = draftToScreen({
    name: 'Tiffin', oneLiner: 'Tiffins', unit: 'subscriber',
    assumptions: [
      { key: 'price', low: 2500, likely: 2500, high: 2500, source: 'your_input', note: 'You wrote: "₹2,500 a month"', quote: '₹2,500 a month' },
      { key: 'platformFee', low: 0.2, likely: 0.25, high: 0.3, source: 'benchmark', note: 'x', ref: 'Petpooja', url: 'https://blog.petpooja.com/x' },
    ],
    stated: [{ key: 'price', value: 2500, quote: '₹2,500 a month' }],
    questions: [{ key: 'capital', ask: 'How much money can you put in at launch?', unit: '₹' }],
    capital: { founderCash: 300000, source: 'your_input' },
    competitors: [], caveats: [],
  })
  assert.deepEqual(d.assumptions.map((a) => a.source), ['user', 'benchmark'])
  assert.equal(d.assumptions[0].quote, '₹2,500 a month')
  assert.equal(d.assumptions[1].url, 'https://blog.petpooja.com/x')
  assert.equal(d.questions[0].key, 'capital')
  assert.equal(d.capital, 300000)
})
test('every status the decision report can show has a badge tone, and words carry the meaning', () => {
  for (const s of ['ok', 'watch', 'flag', 'not assessed']) assert.ok(AUDIT_TONE[s])
  for (const s of ['High', 'Medium', 'Low', 'Not assessed']) assert.ok(LEVEL_TONE[s])
  for (const s of ['Invest', 'Test first', 'Pass']) assert.ok(STANCE_TONE[s])
})

import { AI_PANEL_NOTE_PREFIX, aiPanelNote, ideasByKey } from '../adapters.js'

test('experiment ideas are keyed by assumption, in the fields the Validate screen shows', () => {
  const m = ideasByKey({ targets: ['cac'], experiments: [{ assumption: 'cac', test: 'Run a landing page ad.', durationDays: 5, costInr: 5000, passIf: 'CAC under 400.', source: 'ai_guess' }] })
  assert.deepEqual(m, { cac: { test: 'Run a landing page ad.', costInr: 5000, durationDays: 5, passIf: 'CAC under 400.', fromAI: true } })
  assert.deepEqual(ideasByKey(undefined), {})
  assert.deepEqual(ideasByKey({ experiments: [] }), {})
})
test('the note stored on the price assumption starts with the prefix the screen checks, and uses Indian grouping', () => {
  const n = aiPanelNote({ low: 1900, optimal: 2500, high: 33000 })
  assert.ok(n.startsWith(AI_PANEL_NOTE_PREFIX))
  assert.match(n, /₹1,900–₹33,000/)
  assert.match(n, /optimal ₹2,500/)
})
