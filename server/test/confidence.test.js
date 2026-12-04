import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanContext } from '../src/features/model/validate.js'
import { confidenceReport, LEVELS } from '../src/features/model/confidence.js'

const assumption = (key, label, source, low = 1, likely = 2, high = 3) => ({ key, label, unit: '', low, likely, high, source })
const base = (over = {}, results = {}) => cleanContext({
  template: 'kitchen',
  context: {
    idea: { name: 'Millet bowls', city: 'Chennai', type: 'Local B2C', pitch: 'Bowls.', unit: 'order' },
    decisions: { price_multiplier: 1 },
    assumptions: [assumption('price', 'Price', 'user'), assumption('cac', 'Cost to win a customer', 'ai'), assumption('churn', 'Customers lost each month', 'ai'), assumption('marketSize', 'Reachable customers', 'sample')],
    results: {
      runs: 2000, survival_3y: 0.61, evidence_score_pct: 12,
      what_drives_outcome: [{ assumption: 'Cost to win a customer', share: 0.5 }, { assumption: 'Customers lost each month', share: 0.3 }, { assumption: 'Price', share: 0.2 }],
      cash_month_36_inr: { p10: -200000, median: 1500000, p90: 4200000 },
      ...results,
    },
    competitors: [], strategies: [], failure_causes: [], outcome_class: 'Unproven', ...over,
  },
})
const dimOf = (r, id) => r.dimensions.find((d) => d.id === id)

test('the report has five dimensions, an overall level and no composite score', () => {
  const r = confidenceReport(base())
  assert.deepEqual(r.dimensions.map((d) => d.id), ['inputs', 'precision', 'spread', 'agreement', 'market'])
  assert.ok(LEVELS.includes(r.overall.level))
  assert.equal(JSON.stringify(r).match(/"score"/g), null)
  assert.ok(r.limits.some((l) => /no single score/i.test(l)))
})
test('inputs: guesses that drive the result give Low and name the weak drivers and what to test', () => {
  const d = dimOf(confidenceReport(base()), 'inputs')
  assert.equal(d.level, 'Low')
  assert.match(d.evidence.join(' '), /Cost to win a customer \(AI guess\)/)
  assert.ok(d.raise.length > 0)
})
test('inputs: tested drivers give High, and the level follows the 40 and 70 thresholds', () => {
  assert.equal(dimOf(confidenceReport(base({}, { evidence_score_pct: 39 })), 'inputs').level, 'Low')
  assert.equal(dimOf(confidenceReport(base({}, { evidence_score_pct: 40 })), 'inputs').level, 'Medium')
  assert.equal(dimOf(confidenceReport(base({}, { evidence_score_pct: 70 })), 'inputs').level, 'High')
})
test('inputs: without an engine score it is computed from the drivers and their source tags (plan names accepted)', () => {
  const r = confidenceReport(base({ assumptions: [assumption('price', 'Price', 'evidence'), assumption('cac', 'Cost to win a customer', 'evidence'), assumption('churn', 'Customers lost each month', 'your_input')] }, { evidence_score_pct: undefined }))
  assert.equal(dimOf(r, 'inputs').level, 'High') // 0.8 x 1 + 0.2 x 0.3 -> 86%
})
test('precision: the margin is the 95% sampling error of the survival share', () => {
  const d = dimOf(confidenceReport(base({}, { runs: 2000, survival_3y: 0.5 })), 'precision')
  assert.match(d.evidence[0], /give or take 2\.2 points/)
  assert.equal(d.level, 'Medium')
  assert.equal(dimOf(confidenceReport(base({}, { runs: 5000, survival_3y: 0.5 })), 'precision').level, 'High')
  assert.equal(dimOf(confidenceReport(base({}, { runs: 200, survival_3y: 0.5 })), 'precision').level, 'Low')
})
test('precision says it measures simulation noise, not forecast accuracy', () => {
  assert.match(dimOf(confidenceReport(base()), 'precision').because, /sampling noise/)
})
test('spread: High when even the bad case has cash, Medium when only the bad case runs out, Low when the typical one does', () => {
  const lvl = (c) => dimOf(confidenceReport(base({}, { cash_month_36_inr: c })), 'spread').level
  assert.equal(lvl({ p10: 1, median: 2, p90: 3 }), 'High')
  assert.equal(lvl({ p10: -1, median: 2, p90: 3 }), 'Medium')
  assert.equal(lvl({ p10: -3, median: -2, p90: 1 }), 'Low')
})
test('agreement is Not assessed, never High, when no council or committee was supplied', () => {
  const d = dimOf(confidenceReport(base()), 'agreement')
  assert.equal(d.level, 'Not assessed')
  assert.ok(confidenceReport(base()).notAssessed.includes('Do the council, tornado and committee agree'))
})
test('agreement: the Executioner matching the tornado and no disagreements is High; a mismatch lowers it', () => {
  const ok = confidenceReport(base(), { council: { executioner: { riskiestAssumption: 'cac' } }, committee: { verdict: 'Test first', max_verdict: 'Test first', disagreements: [], capped: false } })
  assert.equal(dimOf(ok, 'agreement').level, 'High')
  const bad = confidenceReport(base(), { council: { executioner: { riskiestAssumption: 'marketSize' } }, committee: { verdict: 'Pass', model_verdict: 'Invest', max_verdict: 'Pass', capped: true, disagreements: [{ council: 'a', simulation: 'b' }] } })
  const d = dimOf(bad, 'agreement')
  assert.equal(d.level, 'Low')
  assert.match(d.evidence.join(' '), /held back by the engine/)
})
test('market: a synthetic panel can lift this to Medium but never High; nothing tested is Low', () => {
  assert.equal(dimOf(confidenceReport(base()), 'market').level, 'Low')
  assert.equal(dimOf(confidenceReport(base(), { panel: { status: 'ok', valid: 20 } }), 'market').level, 'Medium')
  assert.match(dimOf(confidenceReport(base(), { panel: { status: 'skipped', note: 'no sourced profiles' } }), 'market').evidence.join(' '), /skipped: no sourced profiles/)
})
test('market: High only when both price and market size are tested', () => {
  const tested = base({ assumptions: [assumption('price', 'Price', 'test'), assumption('marketSize', 'Reachable customers', 'test'), assumption('cac', 'Cost to win a customer', 'ai')] })
  assert.equal(dimOf(confidenceReport(tested, { panel: { status: 'ok', valid: 20 } }), 'market').level, 'High')
})
test('overall is the weakest assessed dimension and names it', () => {
  const r = confidenceReport(base())
  assert.equal(r.overall.level, 'Low')
  assert.match(r.overall.because, /weakest assessed dimension/)
  assert.ok(dimOf(r, r.dimensions.find((d) => d.title === r.overall.weakestLink).id).level === 'Low')
})
test('overall never counts a dimension that was not assessed as strong', () => {
  const r = confidenceReport(base({}, { runs: undefined, cash_month_36_inr: undefined, evidence_score_pct: 90 }), {})
  assert.ok(r.notAssessed.length >= 2)
  assert.ok(['Low', 'Medium', 'High'].includes(r.overall.level))
})
test('what would raise it is ordered from the weakest dimension, de-duplicated and capped at four', () => {
  const r = confidenceReport(base())
  assert.ok(r.whatWouldRaiseIt.length > 0 && r.whatWouldRaiseIt.length <= 4)
  assert.equal(new Set(r.whatWouldRaiseIt).size, r.whatWouldRaiseIt.length)
})
test('verdict context states the engine cap, with or without a committee', () => {
  assert.match(confidenceReport(base()).verdictContext, /outcome class is Unproven/)
  assert.match(confidenceReport(base(), { committee: { verdict: 'Test first', max_verdict: 'Test first', disagreements: [] } }).verdictContext, /caps it at Test first/)
})
test('the report is deterministic: the same context gives the same report', () => {
  assert.deepEqual(confidenceReport(base()), confidenceReport(base()))
})
