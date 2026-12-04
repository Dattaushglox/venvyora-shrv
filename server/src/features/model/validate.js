// Small, dependency-free validators. Everything an agent returns, and everything a request sends, passes through here.

export const VERDICTS = ['Rethink', 'Risky', 'Unproven', 'Viable']

/** 400 = the caller sent something wrong; 502 = the AI sent something unusable. */
export class AgentError extends Error {
  constructor(message, status = 502) {
    super(message)
    this.status = status
  }
}

/** Plain text, no control characters, bounded length. Anything that is not a string becomes ''. */
export const str = (v, max = 200) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '')

/** Finite number or null. Numeric strings are accepted, empty strings and booleans are not. */
export const num = (v) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
  return Number.isFinite(n) ? n : null
}

export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))
export const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d
export const pick = (v, allowed, fallback = allowed[0]) => (allowed.includes(v) ? v : fallback)

/** First `n` items of an array, mapped by `f`, with anything falsy dropped. Non-arrays give []. */
export const list = (v, n, f) => (Array.isArray(v) ? v.slice(0, n).map(f).filter(Boolean) : [])

/** True for a plain object (not null, not an array). */
export const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

/** Keys that must never be copied from untrusted JSON. */
const UNSAFE = new Set(['__proto__', 'constructor', 'prototype'])
export const safeKey = (k) => typeof k === 'string' && /^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(k) && !UNSAFE.has(k)

/** Verdict never more optimistic than the engine's. An unknown judge verdict falls back to the engine's. */
export function capVerdict(judgeVerdict, engineVerdict) {
  const j = VERDICTS.indexOf(judgeVerdict)
  const e = VERDICTS.indexOf(engineVerdict)
  if (e < 0) throw new AgentError('engine_verdict must be one of ' + VERDICTS.join(', '), 400)
  return j < 0 ? engineVerdict : VERDICTS[Math.min(j, e)]
}

const MAX_CONTEXT_CHARS = 60_000

/**
 * The context every agent is grounded in: the same shape the client's aiContext() produces, plus engine_verdict.
 * Rebuilt field by field, so extra or hostile fields never reach a prompt.
 */
export function cleanContext(body) {
  const c = body?.context
  if (!isObj(c)) throw new AgentError('Send { "context": <aiContext> }.', 400)
  if (JSON.stringify(c).length > MAX_CONTEXT_CHARS) throw new AgentError('Context is too large.', 400)
  if (!isObj(c.idea) || !isObj(c.results)) throw new AgentError('context.idea and context.results are required.', 400)
  if (!Array.isArray(c.assumptions) || c.assumptions.length === 0 || c.assumptions.length > 40) throw new AgentError('context.assumptions must be a list of 1 to 40 items.', 400)

  const assumptions = c.assumptions.map((a) => {
    const low = num(a?.low), likely = num(a?.likely), high = num(a?.high)
    if (!safeKey(a?.key) || low === null || likely === null || high === null) throw new AgentError('Every assumption needs a key, low, likely and high.', 400)
    return { key: a.key, label: str(a.label, 80), unit: str(a.unit, 20), low, likely, high, source: str(a.source, 20) }
  })

  // numbers only, strings bounded: results are copied key by key
  const results = {}
  for (const [k, v] of Object.entries(c.results).slice(0, 40)) {
    if (!safeKey(k)) continue
    results[k] = deepClean(v, 3)
  }

  return {
    idea: { name: str(c.idea.name, 120), city: str(c.idea.city, 80), type: str(c.idea.type, 40), pitch: str(c.idea.pitch, 400), unit: str(c.idea.unit, 20) },
    decisions: isObj(c.decisions) ? deepClean(c.decisions, 2) : {},
    assumptions,
    results,
    competitors: list(c.competitors, 6, (x) => str(x?.name, 80) && { name: str(x.name, 80), note: str(x.note, 200) }),
    strategies: list(c.strategies, 8, (x) => str(x?.name, 80) && { name: str(x.name, 80), survival: num(x.survival) }),
    failure_causes: deepClean(c.failure_causes ?? [], 3),
    engine_verdict: capVerdict(undefined, str(c.engine_verdict, 20)),
  }
}

/** Copies numbers, short strings, arrays and objects up to a depth. Everything else is dropped. */
function deepClean(v, depth) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string') return str(v, 120)
  if (v === null || typeof v === 'boolean') return v
  if (depth <= 0) return null
  if (Array.isArray(v)) return v.slice(0, 30).map((x) => deepClean(x, depth - 1))
  if (isObj(v)) {
    const out = {}
    for (const [k, x] of Object.entries(v).slice(0, 30)) if (safeKey(k)) out[k] = deepClean(x, depth - 1)
    return out
  }
  return null
}
