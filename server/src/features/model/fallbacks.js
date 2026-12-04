/*
 * Non-AI fallbacks. When the AI is missing (no key) or gives nothing usable, every route still answers, in the same
 * shape as the AI answer, with `mode: "fallback"` and a `note` that says why. Nothing here invents a figure:
 *
 *   build        the template's SAMPLE model (tagged "sample"), the founder's own price, strict benchmark bands applied
 *   council      built from the simulation figures: Executioner from the tornado, Positioning from the sheet's
 *                competitors, Pricing at fixed steps. The Customer Microscope is skipped: no figure says who buys.
 *   experiments  the curated experiment library, for targets ranked in code
 *   committee    a rule-based memo from the engine's outcome class and figures, capped at "Test first"
 *                because no judge checked the receipts
 *
 * The panel needs no fallback here: runPanel() already returns status "skipped" with a reason.
 */
import { readFileSync } from 'node:fs'
import { getRoute } from '../../lib/llm.js'
import { benchmarkFor, TEMPLATES } from './benchmarks.js'
import { founderBlocks, founderPriceAssumption, rankTargets } from './agents.js'
import { capVerdict } from './committee.js'
import { judgeIndependence } from './model-metadata.js'
import { clamp, founderPrice, num, round, str } from './validate.js'

const read = (name) => JSON.parse(readFileSync(new URL(`./defaults/${name}.json`, import.meta.url), 'utf8'))
const SAMPLES = Object.fromEntries(TEMPLATES.map((id) => [id, read(id)]))
const { experiments: LIBRARY, direction: BETTER } = read('experiments')

export const sampleFor = (template) => SAMPLES[template] ?? null
export const libraryFor = (key) => LIBRARY[key] ?? null

/** Why the AI did not answer, in words a founder can act on. Never names a provider or echoes an error. */
export function fallbackNote(task) {
  return getRoute(task).length
    ? 'The AI did not give a usable answer, so this was built from your figures without AI. Try again in a minute.'
    : 'No AI provider is set up in server/.env (VERTEX_PROJECT for Vertex AI, or an API key), so this was built from your figures without AI.'
}

// ── formatting: figures shown exactly as the sheet holds them ──
const SOURCE_WORDS = { ai: 'an AI guess', ai_guess: 'an AI guess', sample: 'a sample figure', user: 'your own estimate', your_input: 'your own estimate', benchmark: 'a benchmark' }
const WEAK = new Set(['ai', 'ai_guess', 'sample'])
const inr = (v) => `₹${Math.round(v).toLocaleString('en-IN')}`
const pct = (v) => `${round(v * 100, 1)}%`
export function fmt(a, v) {
  if (a.unit === '%' || /fraction/i.test(a.unit)) return pct(v)
  if (a.unit === '₹' || /^inr/i.test(a.unit)) return inr(v)
  return v >= 1000 ? Math.round(v).toLocaleString('en-IN') : String(round(v, 2))
}

/** The tornado's rows (labels + shares from aiContext) joined back to assumption keys, biggest first. */
function drivers(ctx) {
  const byLabel = Object.fromEntries(ctx.assumptions.map((a) => [a.label, a]))
  return (ctx.results?.what_drives_outcome ?? [])
    .map((r) => ({ a: byLabel[r?.assumption], share: num(r?.share) }))
    .filter((r) => r.a)
}

/** The assumption most likely to break the plan: the biggest tornado driver nobody has tested; else code's ranking. */
function riskiest(ctx) {
  const rows = drivers(ctx)
  const hit = rows.find((r) => r.a.source !== 'test') ?? rows[0]
  if (hit) return hit
  const key = rankTargets(ctx, 1)[0]
  return key ? { a: ctx.assumptions.find((a) => a.key === key), share: null } : null
}

/** "Stop if" line from the bad end of the founder's own range. */
function killLineFor(a) {
  const better = BETTER[a.key]
  if (better === 'low') return `Stop if ${a.label.toLowerCase()} comes in above ${fmt(a, a.high)}, the bad end of your range.`
  if (better === 'high') return `Stop if ${a.label.toLowerCase()} comes in below ${fmt(a, a.low)}, the bad end of your range.`
  return `Stop if the result falls outside ${fmt(a, a.low)} to ${fmt(a, a.high)}, your own range.`
}

// ── F1 · build ────────────────────────────────────────────────────────────────────────────────────
const shortName = (t) => {
  const w = t.replace(/^(a|an|the)\s+/i, '').split(/\s+/).slice(0, 5).join(' ').replace(/[,.;:]$/, '')
  return w.charAt(0).toUpperCase() + w.slice(1)
}

/** The sample's costs were set for the sample's price. Say so when the founder's price is far from it. */
function priceMismatch(price, sample) {
  const ref = sample.assumptions.find((a) => a.key === 'price')?.likely
  if (!price || !ref || (price <= ref * 2 && price >= ref / 2)) return []
  return [`Your price (${inr(price)}) is far from the sample's ${inr(ref)}, but the costs are still the sample's. Update cost per unit and purchases per customer first, or the result will mislead.`]
}

/**
 * The template's sample model. Every value keeps its sample figure and the "sample" tag, except:
 *   - price, when the founder typed one: their number, tagged "your_input";
 *   - a key with a strict benchmark band: clamped into the band and tagged "benchmark", as the AI builder does.
 */
export function buildFallback(request, note) {
  const sample = sampleFor(request.template)
  const pack = benchmarkFor(request.template)
  const founder = founderPriceAssumption(request)
  const assumptions = sample.assumptions.map((s) => {
    if (s.key === 'price' && founder) return founder
    const band = pack?.ranges?.[s.key]
    if (band?.strict) {
      const [low, likely, high] = [s.low, s.likely, s.high].map((v) => clamp(v, band.low, band.high))
      const moved = low !== s.low || likely !== s.likely || high !== s.high
      const out = { key: s.key, low, likely, high, source: 'benchmark', ref: band.source, ...(band.url ? { url: band.url } : {}), note: band.note ?? '' }
      if (moved) Object.assign(out, { clamped: true, original: { low: s.low, likely: s.likely, high: s.high }, flag: 'clamped to benchmark' })
      return out
    }
    return { key: s.key, low: s.low, likely: s.likely, high: s.high, source: 'sample', note: `Sample figure from the ${sample.name.toLowerCase()}. Replace it.` }
  })
  return {
    name: shortName(request.idea).slice(0, 120),
    oneLiner: request.idea.slice(0, 300),
    unit: sample.unit,
    assumptions,
    missing: [],
    ...founderBlocks(request),
    competitors: sample.competitors.map((c) => ({ ...c, source: 'sample', confirm: true })),
    caveats: [
      `These are sample figures from a ${sample.name.toLowerCase()}, not estimates for your idea. Replace each one before trusting the result.`,
      ...priceMismatch(request.price, sample),
    ],
    status: 'fallback',
    mode: 'fallback',
    note,
  }
}

// ── F2 · council ──────────────────────────────────────────────────────────────────────────────────
const NAMES = { executioner: 'Idea Executioner', customer: 'Customer Microscope', positioning: 'Positioning Forge', pricing: 'Pricing Adversary' }
const TAG = 'Built from your figures, no AI'

function executionerFromFigures(ctx) {
  const r = riskiest(ctx)
  if (!r) return null
  const test = libraryFor(r.a.key)
  return {
    riskiestAssumption: r.a.key,
    killTest: test ? `${test.title}: ${test.how}` : `Measure ${r.a.label.toLowerCase()} with real customers before spending more.`,
    killLine: killLineFor(r.a),
    verdict: `${r.a.label} is the assumption that decides this.`,
    finding: r.share !== null
      ? `It drives ${pct(r.share)} of the spread in outcomes, and it is ${SOURCE_WORDS[r.a.source] ?? 'untested'}.`
      : `It has the widest range among the assumptions that drive the outcome, and it is ${SOURCE_WORDS[r.a.source] ?? 'untested'}.`,
    source: 'figures',
  }
}

function positioningFromFigures(ctx) {
  if (!ctx.competitors.length) return null
  return {
    realAlternative: null,
    competitors: ctx.competitors.map((c) => ({ name: c.name, price: null, weakness: c.note, source: 'sheet', confirm: true })),
    verdict: `Your sheet lists ${ctx.competitors.length} competitor${ctx.competitors.length > 1 ? 's' : ''}.`,
    finding: 'Their prices are not in the sheet. Confirm them before running the price-war stress test.',
    source: 'figures',
  }
}

function pricingFromFigures(ctx) {
  let p
  try { p = founderPrice(ctx) } catch { return null }
  return {
    penetration: Math.round(p * 0.85),
    value: Math.round(p),
    premium: Math.round(p * 1.2),
    attacks: [],
    verdict: `${inr(p)} is a guess until someone pays it.`,
    finding: 'Three price points at fixed steps: 15% lower, current and 20% higher, the same steps as the Strategies screen. Simulate each before choosing.',
    source: 'rule',
  }
}

/** Same shape as runCouncil(). Agents that cannot work from figures alone are "skipped" with a reason. */
export function councilFallback(ctx, note) {
  const built = {
    executioner: executionerFromFigures(ctx),
    customer: null, // no figure says which buyers matter
    positioning: positioningFromFigures(ctx),
    pricing: pricingFromFigures(ctx),
  }
  const why = {
    executioner: 'No tornado result or assumption range to rank.',
    customer: 'Choosing who buys needs the AI. No figure in the sheet says which buyers matter.',
    positioning: 'The sheet lists no competitors.',
    pricing: 'The sheet has no price.',
  }
  const council = { status: {} }
  const cards = []
  for (const id of Object.keys(NAMES)) {
    const out = built[id]
    if (out) {
      council[id] = out
      council.status[id] = 'fallback'
      cards.push({ id, name: NAMES[id], status: 'fallback', verdict: out.verdict, finding: out.finding, tag: TAG })
    } else {
      council.status[id] = 'skipped'
      cards.push({ id, name: NAMES[id], status: 'skipped', note: why[id] })
    }
  }
  return { council, competitors: council.positioning?.competitors ?? [], cards, agents: [], complete: false, mode: 'fallback', note }
}

// ── F9 · experiments ──────────────────────────────────────────────────────────────────────────────
/** Same shape as the AI's experiments. Library costs and durations are kept as written, even when over a week. */
export function experimentsFallback(targets, note) {
  const experiments = targets
    .map((key) => [key, libraryFor(key)])
    .filter(([, t]) => t)
    .map(([key, t]) => ({ assumption: key, test: `${t.title}: ${t.how}`, durationDays: t.days, costInr: t.cost, passIf: t.pass, source: 'library' }))
  return { targets, experiments, mode: 'fallback', note }
}

// ── F10 · committee ───────────────────────────────────────────────────────────────────────────────
/**
 * A memo written by rules from the engine's figures. The verdict is the engine's ceiling, but never "Invest":
 * investing needs a judge who checked the receipts, and none did.
 */
export function committeeFallback(ctx, note) {
  const r = ctx.results ?? {}
  const survival = num(r.survival_3y)
  const evidence = num(r.evidence_score_pct)
  const dead12 = num(r.runs_out_in_year_1)
  const ceiling = capVerdict('Invest', ctx.outcome_class).max
  const { verdict } = capVerdict('Test first', ctx.outcome_class)

  const memo = [
    `The engine rates this ${ctx.outcome_class}.`,
    survival !== null && `${pct(survival)} of simulated futures survive three years.`,
    evidence !== null && `${round(evidence, 0)}% of the outcome rests on tested numbers.`,
    ceiling === 'Invest' && 'No AI judge checked the evidence, so the verdict stays at Test first.',
  ].filter(Boolean).join(' ')

  const receipts = [
    survival !== null && { claim: `${pct(survival)} of futures survive three years`, figure: `results.survival_3y = ${survival}` },
    evidence !== null && { claim: `${round(evidence, 0)}% of the outcome rests on evidence`, figure: `results.evidence_score_pct = ${evidence}` },
    dead12 !== null && { claim: `${pct(dead12)} of futures run out of cash in year one`, figure: `results.runs_out_in_year_1 = ${dead12}` },
  ].filter(Boolean)

  const top = drivers(ctx)[0]
  const named = str(ctx.council?.executioner?.riskiestAssumption, 60)
  const disagreements = top && named && named !== top.a.key
    ? [{ council: `The Idea Executioner names ${named}.`, simulation: `The tornado ranks ${top.a.label.toLowerCase()} first.` }]
    : []
  const riskiest_vs_tornado = !top ? 'No tornado result to compare with.'
    : !named ? `No council answer to compare with. The tornado ranks ${top.a.label.toLowerCase()} first.`
    : named === top.a.key ? `Both name ${top.a.label.toLowerCase()}.`
    : `They differ: the Executioner names ${named}, the tornado ranks ${top.a.label.toLowerCase()} first.`

  const weak = drivers(ctx).find((d) => WEAK.has(d.a.source))
  const flattering_number = weak
    ? { what: `${weak.a.label}: ${fmt(weak.a, weak.a.likely)}`, why: `It drives ${pct(weak.share ?? 0)} of the outcome and is still ${SOURCE_WORDS[weak.a.source]}.` }
    : null
  const question_you_cant_answer = weak
    ? `What real result shows ${weak.a.label.toLowerCase()} at ${fmt(weak.a, weak.a.likely)}?`
    : 'What has a paying customer already done that the simulation assumes?'

  const byKey = Object.fromEntries(ctx.assumptions.map((a) => [a.key, a]))
  const conditions = [
    ...rankTargets(ctx, 2).map((k) => `Test ${byKey[k].label.toLowerCase()} with a real experiment and re-simulate.`),
    ...(dead12 !== null && dead12 > 0.15 ? [`Cut the ${pct(dead12)} chance of running out of cash in year one.`] : []),
  ].slice(0, 3)

  return {
    verdict, model_verdict: null, max_verdict: ceiling, capped: false,
    memo, receipts, disagreements, riskiest_vs_tornado, flattering_number, question_you_cant_answer, conditions,
    judge: null, sameFamilyAsCouncil: false, judgeIndependence: judgeIndependence({ judge: null, basis: 'no_judge' }), notes: [note],
    mode: 'fallback', note,
  }
}
