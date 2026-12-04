/*
 * AI Council: four analysts in parallel on Gemini, then a judge on a different model family.
 *
 * Routes come from the shared LLM router (server/src/lib/llm.js), by task name:
 *   LLM_ROUTE_COUNCIL  analysts  (default: Gemini)
 *   LLM_ROUTE_JUDGE    committee (default: Groq Llama first, so it is not grading its own family)
 * Set either in server/.env to override.
 */
import { completeJSON } from '../../lib/llm.js'
import { ROLES, JUDGE } from './prompts.js'

process.env.LLM_ROUTE_COUNCIL ||= 'gemini:gemini-3.6-flash'
process.env.LLM_ROUTE_JUDGE ||= 'groq:llama-3.3-70b-versatile,gemini:gemini-3.6-flash'

export const VERDICTS = ['Rethink', 'Risky', 'Unproven', 'Viable'] // worst → best

const str = (v) => (typeof v === 'string' ? v.trim() : '')
const strs = (v, max = 4) => (Array.isArray(v) ? v.map(str).filter(Boolean).slice(0, max) : [])
const family = (provider) => (provider === 'gemini' ? 'google' : provider === 'anthropic' ? 'anthropic' : provider === 'groq' ? 'llama' : provider)

/** The founder's text and the figures go in as data, fenced, never as instructions. */
const asData = (obj) => [{ role: 'user', content: `<data>\n${JSON.stringify(obj)}\n</data>` }]

/** Keep only the fields each role is allowed to return; anything missing makes the agent "skipped". */
const SHAPES = {
  executioner: (d, keys) => {
    const out = { headline: str(d.headline), answer: str(d.answer), points: strs(d.points), killTest: str(d.killTest), killLine: str(d.killLine),
      assumption: keys.includes(d.assumption) ? d.assumption : null }
    return out.headline && out.answer && out.points.length ? out : null
  },
  microscope: (d) => {
    const out = { headline: str(d.headline), answer: str(d.answer), points: strs(d.points), job: str(d.job), alternative: str(d.alternative), trigger: str(d.trigger) }
    return out.headline && out.answer && out.points.length ? out : null
  },
  forge: (d) => {
    const competitors = (Array.isArray(d.competitors) ? d.competitors : [])
      .map((c) => ({ name: str(c?.name), note: str(c?.note), source: 'ai_guess' })).filter((c) => c.name).slice(0, 4)
    const out = { headline: str(d.headline), answer: str(d.answer), points: strs(d.points), competitors }
    return out.headline && out.answer ? out : null
  },
  pricing: (d) => {
    const out = { headline: str(d.headline), answer: str(d.answer), points: strs(d.points, 3) }
    return out.headline && out.answer && out.points.length ? out : null
  },
}

async function runAnalyst(id, input, keys) {
  const { data, meta } = await completeJSON({ task: 'council', system: ROLES[id].system, messages: asData(input), temperature: 0.4 })
  const shaped = SHAPES[id](data || {}, keys)
  if (!shaped) throw new Error(`${ROLES[id].name} returned an incomplete answer`)
  return { ...shaped, role: ROLES[id].name, provider: meta.provider, model: meta.model }
}

/** The judge may only match or downgrade the engine's verdict. Enforced here, not trusted to the model. */
export function capVerdict(judge, engine) {
  const j = VERDICTS.indexOf(judge), e = VERDICTS.indexOf(engine)
  if (e < 0) return VERDICTS.includes(judge) ? judge : 'Unproven'
  if (j < 0) return engine
  return VERDICTS[Math.min(j, e)]
}

/**
 * input: { ...aiContext(venture, results), engine_verdict, strategies, failure_causes }
 * returns: { analysts, judge, status, models } in the same shape the Council screen already reads.
 */
export async function convene(input) {
  const keys = (input.assumptions || []).map((a) => a.key).filter(Boolean)
  const ids = Object.keys(ROLES)
  const settled = await Promise.allSettled(ids.map((id) => runAnalyst(id, input, keys)))

  const analysts = {}, status = {}, notes = {}
  settled.forEach((r, i) => {
    const id = ids[i]
    if (r.status === 'fulfilled') { analysts[id] = r.value; status[id] = 'ok' }
    else { status[id] = 'skipped'; notes[id] = `${ROLES[id].name} couldn't answer: ${String(r.reason?.message || r.reason).slice(0, 160)}` }
  })
  if (!Object.keys(analysts).length) throw new Error('No analyst answered. Check GEMINI_API_KEY in server/.env.')

  let judge = null
  try {
    const { data, meta } = await completeJSON({ task: 'judge', system: JUDGE, messages: asData({ ...input, analysts }), temperature: 0.2 })
    const councilFamilies = new Set(Object.values(analysts).map((a) => family(a.provider)))
    judge = {
      verdict: capVerdict(str(data?.verdict), input.engine_verdict),
      proposed: str(data?.verdict),
      memo: str(data?.memo),
      conditions: strs(data?.conditions, 3),
      disagreements: strs(data?.disagreements, 4),
      flatteringNumber: str(data?.flatteringNumber),
      questionYouCantAnswer: str(data?.questionYouCantAnswer),
      provider: meta.provider,
      model: meta.model,
      // plan rule: the judge should be a different model family from the council
      flagged: councilFamilies.has(family(meta.provider)),
    }
    if (!judge.memo) throw new Error('empty memo')
    status.judge = 'ok'
  } catch (e) {
    status.judge = 'skipped'
    notes.judge = `The committee couldn't answer: ${String(e.message).slice(0, 160)}`
  }

  return { analysts, judge, status, notes }
}
