/*
 * What the founder already said, and what to ask next. Pure code: no AI call.
 *
 * 1. Stated facts. The Model Builder lists every number the founder wrote, each with the exact words it came from.
 *    Code then checks the claim against the founder's own text: the quote must appear in the idea (ignoring case and
 *    spacing) and the number must be written inside that quote. A claim that fails either check is dropped, so the AI
 *    cannot put words in the founder's mouth. A checked fact is the founder's own figure (source "your_input"), never
 *    clamped to a benchmark, and never replaced by an AI estimate.
 * 2. Questions. For the few numbers only the founder can know (price, capital, capacity, fixed costs, launch cost),
 *    code asks about the most important ones the idea did not state: at most two, so it stays a card, not a form.
 */
import { LIMITS } from './benchmarks.js'

/** Keys a founder can state besides the assumption keys: they become the plan's capital and marketing. */
export const PLAN_KEYS = ['capital', 'marketing']
const PLAN_LIMITS = { capital: [1000, 1_000_000_000], marketing: [0, 100_000_000] }

const squash = (s) => String(s ?? '').toLowerCase().replace(/[‘’“”"']/g, '').replace(/\s+/g, ' ').trim()

const UNIT = [
  [/^(crores?|cr)\b/, 1e7],
  [/^(lakhs?|lacs?|l)\b/, 1e5],
  [/^(k|thousand)\b/, 1e3],
  [/^%/, 0.01],
]
/** Every number written in a piece of text, with Indian multipliers applied: "₹3 lakh" -> 300000, "18%" -> 0.18. */
export function numbersIn(text) {
  const out = []
  const s = String(text ?? '').toLowerCase()
  const re = /(\d[\d,]*(?:\.\d+)?)\s*/g
  let m
  while ((m = re.exec(s))) {
    const base = Number(m[1].replace(/,/g, ''))
    if (!Number.isFinite(base)) continue
    const rest = s.slice(re.lastIndex)
    const unit = UNIT.find(([r]) => r.test(rest))
    out.push(base)
    if (unit) out.push(base * unit[1])
  }
  return out
}

const close = (a, b) => Math.abs(a - b) <= Math.max(1e-9, Math.abs(b) * 0.005)

/** Keys the engine reads PER MONTH. A founder often writes them per day or per week ("120 meals a day"). */
export const MONTHLY_KEYS = new Set(['capacity', 'fixedCosts', 'marketing'])
const PERIOD = [
  [/\b(a|per|each|every)\s+day\b|\bdaily\b|\/\s*day\b|\bper\s+diem\b/i, 30],
  [/\b(a|per|each|every)\s+week\b|\bweekly\b|\/\s*week\b/i, 52 / 12],
  [/\b(a|per|each|every)\s+year\b|\byearly\b|\bannual(ly)?\b|\/\s*year\b/i, 1 / 12],
]
/** How many per-month units one written unit is, for a monthly key: 30 for "a day", about 4.33 for "a week", 1/12 for "a year". */
const toMonth = (key, quote) => (MONTHLY_KEYS.has(key) ? PERIOD.find(([r]) => r.test(quote))?.[1] ?? 1 : 1)

/**
 * Checks the builder's `stated` claims against the idea text.
 * @returns { facts: [{ key, value, quote }], dropped: number }
 */
export function verifyStated(claims, idea) {
  const text = squash(idea)
  const seen = new Set()
  const facts = []
  let dropped = 0
  for (const c of claims ?? []) {
    const key = String(c?.key ?? '')
    const quote = String(c?.quote ?? '').trim()
    const k = toMonth(key, quote)
    const written = numbersIn(quote)
    let value = Number(c?.value)
    // a per-day or per-week figure for a monthly key: accept it already converted, or convert the number as written
    if (k !== 1 && written.some((n) => close(n, value)) && !written.some((n) => close(n * k, value))) value = Math.round(value * k)
    const limits = LIMITS[key] ?? PLAN_LIMITS[key]
    const ok = limits && !seen.has(key) && Number.isFinite(value) && value >= limits[0] && value <= limits[1]
      && quote.length >= 2 && text.includes(squash(quote)) && written.some((n) => close(n * k, value))
    if (!ok) { dropped++; continue }
    seen.add(key)
    facts.push({ key, value, quote: quote.slice(0, 160), ...(k !== 1 ? { converted: k === 30 ? 'per day x 30' : k < 1 ? 'per year / 12' : 'per week x 4.33' } : {}) })
  }
  return { facts, dropped }
}

/** A stated fact as an assumption the founder owns: one value, their words as the note. */
export const statedAssumption = ({ key, value, quote, converted }) => ({ key, low: value, likely: value, high: value, source: 'your_input', quote, note: `You wrote: "${quote}"${converted ? ` (${converted} = a month)` : ''}` })

const UNIT_WORD = { order: 'order', customer: 'customer', subscriber: 'subscription' }
/** Founder-only numbers, most important first, with the question the card asks. */
export const QUESTIONS = [
  { key: 'price', unit: '₹', ask: (u) => `What will you charge for one ${u}?` },
  { key: 'capital', unit: '₹', ask: () => 'How much money can you put in at launch?' },
  { key: 'capacity', unit: 'per month', ask: (u) => `How many ${u}s can you deliver in a month at most?` },
  { key: 'fixedCosts', unit: '₹ a month', ask: () => 'What will you spend each month whatever you sell (rent, salaries, tools)?' },
  { key: 'startupCost', unit: '₹', ask: () => 'What will it cost to launch, one time?' },
]

/** Up to `max` questions for founder-only numbers that were neither stated in the idea nor typed in the form. */
export function questionsFor({ stated = [], request = {}, unit = 'order', max = 2 }) {
  const known = new Set(stated.map((f) => f.key))
  if (request.price) known.add('price')
  if (request.capital !== undefined) known.add('capital')
  const u = UNIT_WORD[unit] ?? 'order'
  return QUESTIONS.filter((q) => !known.has(q.key)).slice(0, max).map((q) => ({ key: q.key, ask: q.ask(u), unit: q.unit }))
}
