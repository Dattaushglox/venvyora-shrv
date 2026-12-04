// Committee judge independence: is the judge on a different, KNOWN model family from the council?
// Unit tests for model-metadata.js, then every route that returns a committee answer (live, saved demo, rule-based, /predict).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRouter } from '../src/features/model/index.js'
import { createDemoCache } from '../src/features/model/demo-cache.js'
import { COUNCIL, builder, committee, experiments } from '../src/features/model/agents.js'
import { CommitteeOut } from '../src/features/model/contract.js'
import { ROUTE_DEFAULTS } from '../src/features/model/routes.js'
import { describeModel, judgeIndependence, sameModelFamily } from '../src/features/model/model-metadata.js'

const GEMINI = 'vertex:google/gemini-3.5-flash'
const CLAUDE = 'vertex-claude:claude-sonnet-5-5'
const ji = (council, judge, basis) => judgeIndependence({ council, judge, basis })

// ── model-metadata.js ───────────────────────────────────────────────────────────────────────────────

test('1. same family: council and judge both on Gemini -> independent false, flagged true', () => {
  const r = ji([GEMINI, GEMINI, GEMINI, GEMINI], GEMINI)
  assert.equal(r.independent, false)
  assert.equal(r.flagged, true)
  assert.equal(r.councilFamily, 'gemini')
  assert.equal(r.judgeFamily, 'gemini')
  assert.match(r.reason, /same model family \(gemini\)/)
})

test('2. different families: Gemini council, Claude judge -> independent true, flagged false', () => {
  const r = ji([GEMINI], CLAUDE)
  assert.deepEqual(r, {
    councilProvider: 'vertex', judgeProvider: 'vertex-claude', councilFamily: 'gemini', judgeFamily: 'claude',
    basis: 'configured_route', independent: true, flagged: false,
    reason: 'The judge (claude) and the council (gemini) are different model families.',
  })
})

test('3. different versions of one family are still one family', () => {
  for (const [a, b] of [
    ['vertex:google/gemini-3.5-flash', 'vertex:google/gemini-3.6-pro'],
    ['gemini:gemini-2.0-flash-lite', 'vertex:google/gemini-3.8-flash|global'],
    ['anthropic:claude-haiku-5-5', 'vertex-claude:claude-opus-5-5'],
    ['openai:gpt-4o-mini', 'openai:o3-mini'],
  ]) {
    const r = ji([a], b)
    assert.equal(r.flagged, true, `${a} vs ${b}`)
    assert.equal(r.independent, false, `${a} vs ${b}`)
  }
})

test('4. the host does not decide the family: same model through two hosts is one family; two families on one host are not', () => {
  assert.equal(ji(['gemini:gemini-3.6-flash'], 'vertex:google/gemini-3.6-flash').flagged, true) // AI Studio and Vertex
  assert.equal(ji(['anthropic:claude-sonnet-5-5'], CLAUDE).flagged, true) // Anthropic API and Vertex
  assert.equal(ji([GEMINI], CLAUDE).flagged, false) // both on Vertex, different families
})

test('5. Gemini vs GPT, including GPT open weights on Groq, is independent', () => {
  assert.equal(ji([GEMINI], 'openai:gpt-4o').independent, true)
  assert.equal(ji([GEMINI], 'groq:openai/gpt-oss-120b').independent, true)
  assert.equal(describeModel('groq:openai/gpt-oss-120b').family, 'gpt')
  assert.equal(describeModel('groq:llama-3.3-70b-versatile').family, 'llama')
})

test('6. unknown on either side is flagged: unknown judge, unknown council, host-only names', () => {
  const unknownJudge = ji([GEMINI], 'groq:some-new-model')
  assert.equal(unknownJudge.flagged, true)
  assert.equal(unknownJudge.judgeFamily, null)
  assert.match(unknownJudge.reason, /judge's model family is not known/)

  const unknownCouncil = ji(['openrouter:mystery-7b'], GEMINI)
  assert.equal(unknownCouncil.flagged, true)
  assert.equal(unknownCouncil.councilFamily, null)
  assert.match(unknownCouncil.reason, /council's model family is not known/)

  assert.equal(ji([], GEMINI).flagged, true) // no council model at all
  assert.equal(describeModel('vertex').family, null) // Vertex hosts several families
  assert.equal(describeModel('gemini').family, 'gemini') // the AI Studio provider serves only Gemini
  assert.equal(ji(['vertex'], CLAUDE).flagged, true)
})

test('7. no AI judge (rule-based answer) is flagged with basis no_judge', () => {
  const r = ji([GEMINI], null, 'no_judge')
  assert.equal(r.flagged, true)
  assert.equal(r.independent, false)
  assert.equal(r.judgeProvider, null)
  assert.equal(r.basis, 'no_judge')
  assert.match(r.reason, /No AI judge ran/)
})

test('8. a mixed council shares a family with the judge if any analyst ran on it', () => {
  const r = ji([GEMINI, 'anthropic:claude-sonnet-5-5'], CLAUDE)
  assert.equal(r.flagged, true)
  assert.equal(r.councilFamily, 'gemini,claude')
  // and a judge that could answer on several entries is independent only if none matches
  assert.equal(ji([GEMINI], [CLAUDE, 'openai:gpt-4o']).independent, true)
  assert.equal(ji([GEMINI], [CLAUDE, 'gemini:gemini-3.6-flash']).independent, false)
})

test('9. output carries no region suffix or anything beyond provider, model family and reason', () => {
  assert.deepEqual(describeModel('vertex:google/gemini-3.5-flash|global'), { provider: 'vertex', model: 'google/gemini-3.5-flash', family: 'gemini' })
  assert.deepEqual(describeModel({ provider: 'Vertex', model: 'google/gemini-3.5-flash' }), { provider: 'vertex', model: 'google/gemini-3.5-flash', family: 'gemini' })
  assert.deepEqual(describeModel(null), { provider: null, model: null, family: null })
  const r = ji(['vertex:google/gemini-3.5-flash|asia-south1'], GEMINI)
  assert.deepEqual(Object.keys(r).sort(), ['basis', 'councilFamily', 'councilProvider', 'flagged', 'independent', 'judgeFamily', 'judgeProvider', 'reason'])
  assert.ok(!JSON.stringify(r).includes('asia-south1'))
  assert.equal(sameModelFamily('fake:test-1', 'fake:test-1'), false) // unknown is never "the same"
})

test('10. the shipped defaults put the judge on the council\'s family, so the configuration itself is flagged', () => {
  const spec = (route) => route.split(',')
  const r = ji(spec(ROUTE_DEFAULTS.COUNCIL), spec(ROUTE_DEFAULTS.COMMITTEE))
  assert.equal(r.flagged, true)
  assert.equal(r.councilFamily, 'gemini')
  assert.equal(r.judgeFamily, 'gemini')
})

// ── routes ──────────────────────────────────────────────────────────────────────────────────────────

const FIXTURE = JSON.parse(readFileSync(new URL('../src/features/model/fixtures/chennai-cloud-kitchen.json', import.meta.url), 'utf8'))
const demoBody = () => structuredClone({ template: FIXTURE.template, context: FIXTURE.context })
const otherBody = () => { const b = demoBody(); b.context.idea.city = 'Pune'; return b }
const silent = () => {}
const vote = { stance: 'Test first', confidence: 'Medium', reasons: ['Unproven guesses.'], receipts: [{ claim: 'Survival', figure: 'results.survival_3y = 0.69' }] }
const LIVE = {
  executioner: { riskiest_assumption: 'cac', kill_test: 'Kill test.', kill_test_cost_inr: 6000, kill_test_days: 7, kill_line: 'CAC above 400.', flaws: [{ flaw: 'No tested CAC', kind: 'fixable', fix: 'Run the ad test' }], verdict: 'v.', finding: 'f.', vote },
  customer: { profiles: [{ id: 'late_shift_it_t1', weight: 5, job: 'Quick healthy lunch', alternative: 'Office canteen', trigger: 'Deadline week' }], verdict: 'v.', finding: 'f.', vote },
  positioning: { real_alternative: 'A chain', binding_constraint: 'Delivery speed at lunch decides who wins.', adjacent_surfaces: [], competitors: [{ name: 'EatFit', price: 280, weakness: 'Price' }, { name: 'Freshmenu', price: 300, weakness: 'Menu' }, { name: 'Tiffin', price: 120, weakness: 'Slow' }], verdict: 'v.', finding: 'f.', vote },
  pricing: { attacks: ['a', 'b', 'c'], penetration: 199, value: 249, premium: 329, verdict: 'v.', finding: 'f.', vote },
  committee: { verdict: 'Test first', memo: 'Memo.', receipts: [{ claim: 'Survival', figure: 'results.survival_3y = 0.69' }], disagreements: [], riskiest_vs_tornado: 'Both name CAC.', flattering_number: { what: 'Survival', why: 'Built on guesses' }, question_you_cant_answer: 'Question?', conditions: ['Test CAC.'] },
}
const BY_SYSTEM = Object.fromEntries([...COUNCIL, builder, committee, experiments].map((d) => [d.system, d.id]))
const asModel = (spec) => { const i = spec.indexOf(':'); return { provider: spec.slice(0, i), model: spec.slice(i + 1) } }
/** Fake model: the committee answers as `judge`, every other agent as `council`. `down` lists agents that fail. */
const fakeAs = ({ council = GEMINI, judge = GEMINI, down = [] } = {}) => async (opts) => {
  const id = BY_SYSTEM[opts.system] ?? 'panel'
  if (down.includes(id) || !LIVE[id]) throw new Error('provider unavailable')
  return { data: LIVE[id], meta: { ...asModel(id === 'committee' ? judge : council), ms: 3 } }
}
const routesAs = (council) => (task) => (task === 'council' ? council.map(asModel) : [asModel(GEMINI)])

async function serve(t, router) {
  const { default: express } = await import('express')
  const app = express()
  app.use(express.json())
  app.use('/api/model', router)
  const server = app.listen(0)
  t.after(() => server.close())
  const base = `http://127.0.0.1:${server.address().port}/api/model`
  const w = console.warn; console.warn = silent; t.after(() => { console.warn = w })
  return {
    post: async (path, b) => { const r = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }); return { code: r.status, json: await r.json() } },
    get: async (path) => (await fetch(base + path)).json(),
  }
}
const make = (opts) => createRouter({ audit: () => silent, demoCache: createDemoCache({ log: silent }), ...opts })

test('11. /committee live, all on Gemini: flagged from what actually ran, and the memo notes say so', async (t) => {
  const { post } = await serve(t, make({ complete: fakeAs(), routes: routesAs([GEMINI]) }))
  const { code, json } = await post('/committee', otherBody())
  assert.equal(code, 200)
  const d = json.data
  assert.equal(CommitteeOut.safeParse(d).success, true)
  assert.deepEqual(d.judge, { provider: 'vertex', model: 'google/gemini-3.5-flash' })
  assert.equal(d.judgeIndependence.flagged, true)
  assert.equal(d.judgeIndependence.independent, false)
  assert.equal(d.judgeIndependence.basis, 'configured_route')
  assert.equal(d.sameFamilyAsCouncil, true)
  assert.ok(d.notes.includes(d.judgeIndependence.reason))
  assert.equal(d.provenance.source, 'live_ai')
})

test('12. /committee: a caller cannot claim independence through council_providers', async (t) => {
  const { post } = await serve(t, make({ complete: fakeAs(), routes: routesAs([GEMINI]) }))
  const { json } = await post('/committee', { ...otherBody(), council_providers: ['anthropic:claude-sonnet-5-5'] })
  assert.equal(json.data.judgeIndependence.flagged, true)
  assert.equal(json.data.judgeIndependence.councilFamily, 'gemini')
})

test('13. /committee with the judge on Claude and the council on Gemini: independent, no flag, no note', async (t) => {
  const { post } = await serve(t, make({ complete: fakeAs({ judge: CLAUDE }), routes: routesAs([GEMINI, 'gemini:gemini-3.6-flash']) }))
  const d = (await post('/committee', otherBody())).json.data
  assert.equal(d.judgeIndependence.independent, true)
  assert.equal(d.judgeIndependence.flagged, false)
  assert.equal(d.sameFamilyAsCouncil, false)
  assert.deepEqual(d.notes, [])
})

test('14. /committee with no usable council route (no keys): the council family is unknown, so flagged', async (t) => {
  const { post } = await serve(t, make({ complete: fakeAs({ judge: CLAUDE }), routes: () => [] }))
  const d = (await post('/committee', otherBody())).json.data
  assert.equal(d.judgeIndependence.flagged, true)
  assert.equal(d.judgeIndependence.councilFamily, null)
  assert.equal(d.sameFamilyAsCouncil, false)
})

test('15. /committee rule-based fallback: no judge ran, flagged, basis no_judge', async (t) => {
  const { post } = await serve(t, make({ complete: fakeAs({ down: ['committee'] }), routes: routesAs([GEMINI]) }))
  const d = (await post('/committee', otherBody())).json.data
  assert.equal(d.provenance.source, 'rule_based_fallback')
  assert.equal(d.judge, null)
  assert.equal(d.judgeIndependence.basis, 'no_judge')
  assert.equal(d.judgeIndependence.flagged, true)
  assert.equal(CommitteeOut.safeParse(d).success, true)
})

test('16. /committee saved demo answer: independence from the models the saved run recorded (Gemini on both sides)', async (t) => {
  const { post } = await serve(t, make({ complete: fakeAs({ down: ['committee'] }), routes: routesAs([CLAUDE]) }))
  const d = (await post('/committee', demoBody())).json.data
  assert.equal(d.provenance.source, 'demo_cache')
  assert.equal(d.judgeIndependence.basis, 'saved_answer')
  assert.equal(d.judgeIndependence.councilFamily, 'gemini') // from the saved run, not today's configured route (Claude here)
  assert.equal(d.judgeIndependence.flagged, true)
  assert.equal(CommitteeOut.safeParse(d).success, true)
})

test('17. /predict: the council that ran in this request is compared with the judge that answered', async (t) => {
  const same = await serve(t, make({ complete: fakeAs(), routes: routesAs([CLAUDE]) }))
  const a = (await same.post('/predict', otherBody())).json.data.committee
  assert.equal(a.judgeIndependence.basis, 'this_request')
  assert.equal(a.judgeIndependence.flagged, true) // both ran on Gemini, whatever the configured route says

  const split = await serve(t, make({ complete: fakeAs({ judge: CLAUDE }), routes: routesAs([GEMINI]) }))
  const b = (await split.post('/predict', otherBody())).json.data.committee
  assert.equal(b.judgeIndependence.independent, true)
  assert.equal(b.judgeIndependence.flagged, false)

  const noCouncil = await serve(t, make({ complete: fakeAs({ judge: CLAUDE, down: ['executioner', 'customer', 'positioning', 'pricing'] }), routes: routesAs([GEMINI]) }))
  const c = (await noCouncil.post('/predict', otherBody())).json.data.committee
  assert.equal(c.judgeIndependence.flagged, true) // no analyst answered, so there is nothing to be independent of
  assert.equal(c.judgeIndependence.councilFamily, null)
})

test('18. GET /meta reports what the configuration allows, flagged for the shipped all-Gemini routes', async (t) => {
  const { get } = await serve(t, make({ complete: fakeAs(), routes: (task) => (ROUTE_DEFAULTS[task.toUpperCase()] ?? '').split(',').map(asModel) }))
  const m = await get('/meta')
  assert.equal(m.judge_independence.flagged, true)
  assert.equal(m.judge_independence.basis, 'configured_route')
})
