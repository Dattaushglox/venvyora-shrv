import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanContext } from '../src/features/model/validate.js'
import { BAND, BASE_WEIGHT, bandOf, decide, skew, unitEconomics } from '../src/features/model/decide.js'

const A = (key, label, source, likely, low = likely * 0.8, high = likely * 1.2) => ({ key, label, unit: '', low, likely, high, source })
const ctxOf = (over = {}, results = {}, assumptions) => cleanContext({
  template: 'kitchen',
  context: {
    idea: { name: 'Millet bowls', city: 'Chennai', type: 'Local B2C', pitch: 'Bowls.', unit: 'order' },
    decisions: { price_multiplier: 1 },
    assumptions: assumptions ?? [A('price', 'Price', 'user', 229), A('unitCost', 'Cost per unit', 'benchmark', 110), A('platformFee', 'Platform fees', 'benchmark', 0.2), A('ordersPerCustomer', 'Purchases per customer', 'ai', 3.2), A('cac', 'Cost to win a customer', 'ai', 220), A('churn', 'Customers lost each month', 'ai', 0.18), A('referral', 'Word of mouth', 'ai', 0.08), A('marketSize', 'Reachable customers', 'sample', 30000)],
    results: {
      runs: 2000, survival_3y: 0.61, evidence_score_pct: 12, break_even_by_month_18: 0.4, runs_out_in_year_1: 0.1, median_break_even_month: 14,
      what_drives_outcome: [{ assumption: 'Cost to win a customer', share: 0.5 }, { assumption: 'Customers lost each month', share: 0.3 }],
      cash_month_36_inr: { p10: -200000, median: 1500000, p90: 4200000 },
      ...results,
    },
    competitors: [], strategies: [],
    failure_causes: [{ key: 'cash', label: 'Cash ran out', share: 0.6, count: 60 }],
    outcome_class: 'Unproven', ...over,
  },
})

const vote = (stance, confidence = 'High', extra = {}) => ({ stance, confidence, reasons: ['because'], receipts: [{ claim: 'c', figure: 'f' }], ...extra })
const councilOf = (stances, extra = {}) => ({
  executioner: { riskiestAssumption: 'cac', killTest: 'Run a 7-day ad test.', killLine: 'CAC above 400.', flaws: [{ flaw: 'No tested CAC', kind: 'fixable', fix: 'test it' }], vote: vote(stances.executioner ?? 'Test first') },
  customer: { vote: vote(stances.customer ?? 'Test first') },
  positioning: { bindingConstraint: 'Delivery speed at lunchtime decides who wins here.', adjacentSurfaces: [{ surface: 'Office catering', why: 'bulk', evidenceNeeded: 'three paid trials' }], vote: vote(stances.positioning ?? 'Test first') },
  pricing: { vote: vote(stances.pricing ?? 'Test first') },
  ...extra,
})
const committee = (verdict, over = {}) => ({ verdict, model_verdict: verdict, capped: false, max_verdict: verdict, memo: 'Memo.', receipts: [{ claim: 'a', figure: 'b' }, { claim: 'c', figure: 'd' }, { claim: 'e', figure: 'f' }], disagreements: [], question_you_cant_answer: 'Who is the first paying customer?', ...over })
/** A context where nothing is a low-confidence guess, so the confidence gate does not bind. */
const strong = (over = {}, results = {}) => ctxOf(over, { evidence_score_pct: 85, runs: 5000, survival_3y: 0.8, cash_month_36_inr: { p10: 100000, median: 2000000, p90: 5000000 }, ...results },
  [A('price', 'Price', 'test', 229), A('unitCost', 'Cost per unit', 'benchmark', 110), A('platformFee', 'Platform fees', 'benchmark', 0.2), A('ordersPerCustomer', 'Purchases per customer', 'test', 3.2), A('cac', 'Cost to win a customer', 'test', 220), A('churn', 'Customers lost each month', 'test', 0.03), A('marketSize', 'Reachable customers', 'test', 30000)])
const allInvest = () => councilOf({ executioner: 'Invest', customer: 'Invest', positioning: 'Invest', pricing: 'Invest' })
const rule = (r, id) => r.constraints.find((c) => c.id === id)

// ── the tally ───────────────────────────────────────────────────────────────────────────────────────
test('with no agents at all, the engine alone decides and every missing voter is listed', () => {
  const r = decide(ctxOf())
  assert.equal(r.decision, 'Test first')
  assert.equal(r.votes.tally.length, 1)
  assert.equal(r.votes.tally[0].id, 'engine')
  assert.equal(r.votes.abstained.length, 6)
  assert.equal(JSON.stringify(r).match(/"score"/g), null)
})
test('a vote weighs base weight times confidence', () => {
  const r = decide(ctxOf(), { council: councilOf({}), committee: committee('Test first') })
  const w = (id) => r.votes.tally.find((t) => t.id === id).weight
  assert.equal(w('executioner'), BASE_WEIGHT.executioner * 1) // High confidence
  assert.equal(w('committee'), BASE_WEIGHT.committee * 1)
})
test('bandOf: a tie on either edge goes to the cautious side', () => {
  assert.equal(bandOf(BAND), 'Test first')
  assert.equal(bandOf(BAND + 0.0001), 'Invest')
  assert.equal(bandOf(-BAND), 'Pass')
  assert.equal(bandOf(-BAND + 0.0001), 'Test first')
})
test('a vote without receipts counts half', () => {
  const c = councilOf({}); c.pricing.vote.receipts = []
  const r = decide(ctxOf(), { council: c })
  const p = r.votes.tally.find((t) => t.id === 'pricing')
  assert.equal(p.weight, BASE_WEIGHT.pricing * 0.5)
  assert.match(p.notes[0], /No receipts/)
})
test('the Executioner voting Pass without a fatal flaw counts half: labelling, not fixing', () => {
  const c = councilOf({ executioner: 'Pass' })
  const labelled = decide(ctxOf(), { council: c }).votes.tally.find((t) => t.id === 'executioner')
  assert.equal(labelled.weight, BASE_WEIGHT.executioner * 0.5)
  assert.match(labelled.notes.join(' '), /fatal flaw/)
  c.executioner.flaws = [{ flaw: 'Every sale loses money', kind: 'fatal', fix: 'none' }]
  assert.equal(decide(ctxOf(), { council: c }).votes.tally.find((t) => t.id === 'executioner').weight, BASE_WEIGHT.executioner)
})
test('the buyer panel is a Low-confidence voice that can never vote Invest', () => {
  const ok = { status: 'ok', valid: 20, buyRate: 0.9, founderPriceInr: 229, low: 190, optimal: 250, high: 330 }
  const v = decide(ctxOf(), { panel: ok }).votes.tally.find((t) => t.id === 'panel')
  assert.deepEqual([v.stance, v.confidence], ['Test first', 'Low'])
  assert.equal(decide(ctxOf(), { panel: { ...ok, buyRate: 0.1 } }).votes.tally.find((t) => t.id === 'panel').stance, 'Pass')
  const skipped = decide(ctxOf(), { panel: { status: 'skipped', note: 'no sourced profiles' } })
  assert.match(skipped.votes.abstained.find((a) => a.voter === 'Buyer panel').why, /no sourced profiles/)
})

// ── hard rules ──────────────────────────────────────────────────────────────────────────────────────
test('the engine class is a ceiling: every agent voting Invest on a Fragile result still gives Pass', () => {
  const r = decide(ctxOf({ outcome_class: 'Fragile' }), { council: allInvest(), committee: committee('Invest') })
  assert.equal(r.decision, 'Pass')
  assert.match(r.bindingRule, /^Capped by a hard rule/)
  assert.equal(rule(r, 'engine_class_ceiling').applied, true)
  assert.ok(r.dissent.some((d) => /held back/.test(d.direction)))
})
test('a strong, tested, Resilient result with every agent voting Invest gives Invest', () => {
  const r = decide(strong({ outcome_class: 'Resilient' }), { council: allInvest(), committee: committee('Invest', { disagreements: [] }), panel: null })
  assert.equal(r.confidence.overall.level !== 'Low', true, JSON.stringify(r.confidence.overall))
  assert.equal(r.decision, 'Invest')
  assert.match(r.bindingRule, /^Decided by the weighted votes/)
})
test('cash veto: if the realistic case runs out of cash, the decision cannot be Invest', () => {
  const r = decide(strong({ outcome_class: 'Resilient' }, { scenarios: [{ name: 'Best case', cash_out_month: null }, { name: 'Realistic', cash_out_month: 14 }] }), { council: allInvest(), committee: committee('Invest') })
  assert.equal(r.decision, 'Test first')
  assert.equal(rule(r, 'cash_veto').applied, true)
  assert.match(rule(r, 'cash_veto').why, /realistic case cash runs out in month 14/)
  const negative = decide(strong({ outcome_class: 'Resilient' }, { cash_month_36_inr: { p10: -5, median: -1, p90: 3 } }), { council: allInvest(), committee: committee('Invest') })
  assert.equal(rule(negative, 'cash_veto').applied, true)
})
test('cash veto does not fire on the median month among FAILED futures: that is not the typical future', () => {
  const r = decide(strong({ outcome_class: 'Resilient' }, { median_month_cash_runs_out: 4, runs_out_in_year_1: 0.3 }), { council: allInvest(), committee: committee('Invest') })
  assert.equal(rule(r, 'cash_veto'), undefined)
  assert.equal(r.decision, 'Invest')
})
test('structural loss: a unit that loses money caps the decision at Pass, whatever the agents say', () => {
  const sheet = [A('price', 'Price', 'test', 100), A('unitCost', 'Cost per unit', 'test', 130), A('platformFee', 'Platform fees', 'benchmark', 0.2)]
  const r = decide(ctxOf({ outcome_class: 'Resilient' }, {}, sheet), { council: allInvest(), committee: committee('Invest') })
  assert.equal(r.decision, 'Pass')
  assert.equal(rule(r, 'structural_loss').applied, true)
  assert.equal(r.mistakeAudit.find((m) => m.id === 'loss_diagnosis').status, 'flag')
})
test('low overall confidence gates Invest even on a Resilient result', () => {
  const r = decide(ctxOf({ outcome_class: 'Resilient' }), { council: allInvest(), committee: committee('Invest') })
  assert.equal(r.confidence.overall.level, 'Low')
  assert.equal(r.decision, 'Test first')
  assert.equal(rule(r, 'low_confidence_gate').applied, true)
})
test('asymmetry softener: a thin Pass on a right-skewed result with real survival becomes Test first; without survival it stays Pass', () => {
  const pass = () => councilOf({ executioner: 'Pass', customer: 'Pass', positioning: 'Pass', pricing: 'Pass' }, {})
  const withFatal = () => { const c = pass(); c.executioner.flaws = [{ flaw: 'x', kind: 'fatal', fix: 'y' }]; return c }
  const skewed = { cash_month_36_inr: { p10: -200000, median: 100000, p90: 900000 } }
  const soft = decide(ctxOf({}, { ...skewed, survival_3y: 0.6 }), { council: withFatal(), committee: committee('Pass') })
  assert.equal(soft.decision, 'Test first')
  assert.equal(rule(soft, 'asymmetry_softener').applied, true)
  const hard = decide(ctxOf({}, { ...skewed, survival_3y: 0.3 }), { council: withFatal(), committee: committee('Pass') })
  assert.equal(hard.decision, 'Pass')
})

// ── mistake audit ───────────────────────────────────────────────────────────────────────────────────
const audit = (r, id) => r.mistakeAudit.find((m) => m.id === id)
test('the audit covers the seven lessons, in order', () => {
  assert.deepEqual(decide(ctxOf()).mistakeAudit.map((m) => m.id), ['crowded_market', 'flaw_triage', 'loss_diagnosis', 'compounding', 'second_act', 'mechanics_vs_substance', 'leaky_bucket'])
})
test('unit economics are computed from the sheet: contribution, lifetime value to cost, payback', () => {
  const u = unitEconomics(ctxOf())
  assert.equal(u.contributionPerUnitInr, 73.2) // 229 x (1 - 0.2) - 110
  assert.equal(u.ltvToCac, 5.9) // 73.2 x 3.2 per month / 0.18 churn / 220
  assert.equal(u.lossKind, 'stage')
  assert.equal(unitEconomics(ctxOf({}, {}, [A('price', 'Price', 'user', 229)])), null)
})
test('a customer that returns less than they cost to win is a structural loss even when each sale makes money', () => {
  const sheet = [A('price', 'Price', 'user', 229), A('unitCost', 'Cost', 'user', 110), A('platformFee', 'Fee', 'user', 0.2), A('ordersPerCustomer', 'Orders', 'user', 1), A('cac', 'CAC', 'user', 900), A('churn', 'Churn', 'user', 0.3)]
  assert.equal(unitEconomics(ctxOf({}, {}, sheet)).lossKind, 'structural')
})
test('crowded market: needs a named binding constraint; none is Not assessed, not a pass', () => {
  assert.equal(audit(decide(ctxOf(), { council: councilOf({}) }), 'crowded_market').status, 'ok')
  assert.equal(audit(decide(ctxOf()), 'crowded_market').status, 'not assessed')
  const c = councilOf({}); c.positioning.bindingConstraint = 'It is crowded.'
  assert.equal(audit(decide(ctxOf(), { council: c }), 'crowded_market').status, 'watch')
})
test('flaw triage: a fatal flaw is flagged; fixable flaws are work to do', () => {
  assert.match(audit(decide(ctxOf(), { council: councilOf({}) }), 'flaw_triage').finding, /work to do/)
  const c = councilOf({}); c.executioner.flaws = [{ flaw: 'Every sale loses money', kind: 'fatal', fix: 'none' }]
  assert.equal(audit(decide(ctxOf(), { council: c }), 'flaw_triage').status, 'flag')
})
test('compounding: a right-skewed result is flagged as understated by its median', () => {
  const s = skew(ctxOf({}, { cash_month_36_inr: { p10: -100, median: 100, p90: 900 } }))
  assert.equal(s.rightSkewed, true)
  assert.equal(audit(decide(ctxOf({}, { cash_month_36_inr: { p10: -100, median: 100, p90: 900 } })), 'compounding').status, 'watch')
  assert.equal(audit(decide(ctxOf({}, { cash_month_36_inr: { p10: 0, median: 100, p90: 150 } })), 'compounding').status, 'ok')
})
test('second act: adjacent surfaces are listed as unpriced, never counted', () => {
  const a = audit(decide(ctxOf(), { council: councilOf({}) }), 'second_act')
  assert.match(a.finding, /unpriced/)
  assert.equal(a.source, 'ai_guess')
})
test('mechanics vs substance: cash failures on a unit that works are a runway problem; market failures are the business', () => {
  assert.match(audit(decide(ctxOf()), 'mechanics_vs_substance').finding, /runway or capacity problem/)
  assert.equal(audit(decide(ctxOf({ failure_causes: [{ key: 'market', label: 'Not enough customers', share: 0.7 }] })), 'mechanics_vs_substance').status, 'flag')
})
test('leaky bucket: heavy monthly churn is flagged', () => {
  assert.equal(audit(decide(ctxOf()), 'leaky_bucket').status, 'flag') // 18% a month
  assert.equal(audit(decide(strong()), 'leaky_bucket').status, 'ok') // 3% a month
})

// ── prediction and report ───────────────────────────────────────────────────────────────────────────
test('the prediction states survival with its margin, cash in lakh and the main failure cause, in plain words', () => {
  const p = decide(ctxOf()).prediction
  assert.match(p.statement, /about 61% of 2,000 simulated futures are still operating through month 36 \(give or take 2\.1 points\)/)
  assert.match(p.statement, /₹15\.0 lakh/)
  assert.match(p.statement, /most common cause is cash ran out/)
  assert.match(p.basis, /not a real-world probability/)
})
test('what would prove this wrong comes from the Executioner and the committee', () => {
  const r = decide(ctxOf(), { council: councilOf({}), committee: committee('Test first') })
  assert.equal(r.whatWouldProveThisWrong[0].killLine, 'CAC above 400.')
  assert.match(r.whatWouldProveThisWrong[1].killLine, /first paying customer/)
})
test('the report carries confidence, limits and the source of the lenses', () => {
  const r = decide(ctxOf())
  assert.ok(['Low', 'Medium', 'High'].includes(r.confidence.overall.level))
  assert.ok(r.limits.some((l) => /calibration choices/.test(l)))
  assert.match(r.source, /Domínguez Ibar/)
})
test('the same inputs always give the same report', () => {
  const x = () => decide(ctxOf(), { council: councilOf({}), committee: committee('Test first') })
  assert.deepEqual(x(), x())
})
test('dissent names who disagreed with the decision and which way', () => {
  const r = decide(ctxOf({ outcome_class: 'Fragile' }), { council: councilOf({ pricing: 'Invest' }) })
  const d = r.dissent.find((x) => x.voter === 'Pricing Adversary')
  assert.match(d.direction, /held back/)
})
