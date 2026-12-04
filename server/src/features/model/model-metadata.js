/*
 * Which model family is behind an agent, and whether the committee judge is independent of the council.
 *
 * The plan wants the judge on a different model family from the council, so it is not grading its own family's work.
 * Today every agent runs on Gemini (routes.js), so the judge is NOT independent, and the committee must say so.
 *
 *   describeModel('vertex:google/gemini-3.5-flash|global') -> { provider: 'vertex', model: 'google/gemini-3.5-flash', family: 'gemini' }
 *   judgeIndependence({ council: [...specs], judge: spec, basis }) -> the `judgeIndependence` block of a committee answer
 *
 * Rules:
 *   - The MODEL name decides the family, not the host: Gemini on AI Studio and Gemini on Vertex are one family;
 *     Claude on Vertex is Claude. Version strings never matter (gemini-3.5-flash and gemini-3.6-pro are one family).
 *   - A host alone (vertex, groq, openrouter, ollama) says nothing about the family: unknown.
 *   - Independence is claimed only when every family on both sides is known and the two sides share none.
 *     Unknown on either side, or no AI judge at all, is flagged.
 *   - Inputs come from the server's own records (the meta of the call that answered, or the configured route),
 *     never from model names a caller sends.
 */

/** Model-name patterns → family. Order matters only where names could overlap. */
const BY_MODEL = [
  [/gemini|gemma/, 'gemini'],
  [/claude/, 'claude'],
  [/(^|[/:])(gpt|o\d)([-.\w]|$)|chatgpt/, 'gpt'],
  [/llama/, 'llama'],
  [/mistral|mixtral|codestral/, 'mistral'],
  [/qwen/, 'qwen'],
  [/deepseek/, 'deepseek'],
]
/** Hosts that only ever serve one family, so the provider alone is enough. Multi-family hosts are absent on purpose. */
const SINGLE_FAMILY_PROVIDERS = { gemini: 'gemini', anthropic: 'claude', 'vertex-claude': 'claude', openai: 'gpt' }

/**
 * @param spec "provider", "provider:model", "provider:model|location", or { provider, model }
 * @returns { provider, model, family } with nulls for what is not known. The "|location" suffix is dropped.
 */
export function describeModel(spec) {
  let provider = null
  let model = null
  if (spec && typeof spec === 'object') {
    provider = spec.provider || null
    model = spec.model || null
  } else if (typeof spec === 'string' && spec.trim()) {
    const s = spec.trim()
    const i = s.indexOf(':')
    provider = (i < 0 ? s : s.slice(0, i)) || null
    model = i < 0 ? null : s.slice(i + 1) || null
  }
  provider = provider ? String(provider).toLowerCase().slice(0, 40) : null
  model = model ? String(model).split('|')[0].slice(0, 80) || null : null
  const m = (model || '').toLowerCase()
  const family = (m && BY_MODEL.find(([re]) => re.test(m))?.[1]) || SINGLE_FAMILY_PROVIDERS[provider] || null
  return { provider, model, family }
}

/** True only when both families are known and equal. */
export const sameModelFamily = (a, b) => {
  const fa = describeModel(a).family
  return Boolean(fa && fa === describeModel(b).family)
}

const BASIS = ['this_request', 'configured_route', 'saved_answer', 'no_judge']
const joined = (xs) => (xs.length ? [...new Set(xs)].join(',') : null)

/**
 * @param council specs of the models that answered for the council (or could, for basis "configured_route")
 * @param judge   spec of the model that answered as judge, a list of possible ones, or null when no AI judge ran
 * @param basis   where the council side comes from: this_request | configured_route | saved_answer | no_judge
 */
export function judgeIndependence({ council = [], judge = null, basis = 'configured_route' } = {}) {
  const c = (Array.isArray(council) ? council : [council]).filter(Boolean).map(describeModel).filter((d) => d.provider || d.model)
  const j = (Array.isArray(judge) ? judge : [judge]).filter(Boolean).map(describeModel).filter((d) => d.provider || d.model)
  const cf = c.map((d) => d.family)
  const jf = j.map((d) => d.family)
  const base = {
    councilProvider: joined(c.map((d) => d.provider).filter(Boolean)),
    judgeProvider: joined(j.map((d) => d.provider).filter(Boolean)),
    councilFamily: cf.length && cf.every(Boolean) ? joined(cf) : null,
    judgeFamily: jf.length && jf.every(Boolean) ? joined(jf) : null,
    basis: BASIS.includes(basis) ? basis : 'configured_route',
  }
  const verdict = (independent, reason) => ({ ...base, independent, flagged: !independent, reason })

  if (!j.length) return verdict(false, 'No AI judge ran (rule-based answer), so nothing independent checked the council.')
  if (!base.judgeFamily) return verdict(false, "The judge's model family is not known, so its independence cannot be confirmed.")
  if (!c.length || !base.councilFamily) return verdict(false, "The council's model family is not known, so the judge's independence cannot be confirmed.")
  const shared = jf.filter((f) => cf.includes(f))
  if (shared.length) return verdict(false, `Council and judge use the same model family (${joined(shared)}). The judge's checks come from its own role and the verdict cap in code, not from a second model.`)
  return verdict(true, `The judge (${base.judgeFamily}) and the council (${base.councilFamily}) are different model families.`)
}
