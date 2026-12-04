/*
 * F2 · the AI Council. Four analysts run in parallel; each has one persona, a fixed JSON answer and one forcing question.
 * An analyst that fails twice is skipped with a visible note and the others still answer. Output matches the v2 BusinessModel
 * contract: `council` (with a status per agent) and `competitors`. Everything here is an AI guess, never a fact.
 */
import { COUNCIL } from './agents.js'
import { audienceLibrary } from './audiences.js'
import { callAgent, publicError } from './run.js'
import { AgentError } from './validate.js'

const KEY = { executioner: 'executioner', customer: 'customer', positioning: 'positioning', pricing: 'pricing' }

export async function runCouncil(ctx, template, { complete, log = () => {} }) {
  const withLibrary = { ...ctx, library: audienceLibrary(template).map(({ id, name }) => ({ id, name })) }
  const settled = await Promise.allSettled(COUNCIL.map((def) => callAgent(def, withLibrary, { complete })))

  const council = { status: {} }
  const cards = []
  const agents = []
  settled.forEach((r, i) => {
    const def = COUNCIL[i]
    if (r.status === 'fulfilled') {
      council[KEY[def.id]] = r.value.out
      council.status[def.id] = 'ok'
      cards.push({ id: def.id, name: def.name, status: 'ok', verdict: r.value.out.verdict, finding: r.value.out.finding, tag: 'AI guess, please confirm' })
      agents.push({ ...r.value.meta, ok: true })
      log(r.value.meta)
    } else {
      console.warn(`[model] ${def.id} skipped:`, r.reason?.message)
      council.status[def.id] = 'skipped'
      cards.push({ id: def.id, name: def.name, status: 'skipped', note: publicError(r.reason) })
      agents.push({ agent: def.id, ok: false, error: publicError(r.reason) })
    }
  })
  if (!Object.values(council.status).includes('ok')) throw new AgentError('The council could not answer. Check the API key in server/.env and try again.')

  return { council, competitors: council.positioning?.competitors ?? [], cards, agents, complete: Object.values(council.status).every((s) => s === 'ok') }
}

/*
 * The view client/src/features/council/Council.jsx reads today (from this branch's first council route):
 *   data.analysts.{executioner, microscope, forge, pricing}.{headline, answer, points, ...}
 *   data.status.{executioner, microscope, forge, pricing}: only "ok" analysts replace the screen's figures-based card
 *   data.notes.<id>: why an analyst did not answer; data.judge: null (the committee is its own call now)
 * Added next to the v2 fields, so the screen keeps working until it moves to `council` / `cards`.
 */
const LEGACY = { executioner: 'executioner', customer: 'microscope', positioning: 'forge', pricing: 'pricing' }

export function legacyView(out, template) {
  const names = Object.fromEntries(audienceLibrary(template).map((p) => [p.id, p.name]))
  const meta = Object.fromEntries(out.agents.filter((a) => a.ok).map((a) => [a.agent, a]))
  const who = (id) => ({ provider: meta[id]?.provider ?? null, model: meta[id]?.model ?? null })
  const c = out.council
  const ok = (id) => c.status[id] === 'ok'
  const analysts = {}
  if (ok('executioner')) {
    const e = c.executioner
    analysts.executioner = { role: 'Idea Executioner', headline: e.verdict, answer: e.finding, points: [e.killTest, `Kill line: ${e.killLine}`], assumption: e.riskiestAssumption, killTest: e.killTest, killLine: e.killLine, ...who('executioner') }
  }
  if (ok('customer')) {
    const m = c.customer, first = m.profiles[0]
    analysts.microscope = { role: 'Customer Microscope', headline: m.verdict, answer: m.finding, points: m.profiles.map((p) => `${names[p.id] ?? p.id}: ${p.job}`), job: first.job, alternative: first.alternative, trigger: first.trigger, ...who('customer') }
  }
  if (ok('positioning')) {
    const f = c.positioning
    analysts.forge = { role: 'Positioning Forge', headline: f.verdict, answer: f.realAlternative ?? f.finding, points: f.competitors.map((x) => `${x.name}: ${x.weakness}`), competitors: f.competitors.map((x) => ({ name: x.name, note: x.weakness, price: x.price, source: x.source })), ...who('positioning') }
  }
  if (ok('pricing')) {
    const p = c.pricing
    analysts.pricing = { role: 'Pricing Adversary', headline: p.verdict, answer: p.finding, points: p.attacks, ...who('pricing') }
  }
  const notes = { judge: 'The investment committee is a separate call now: POST /api/model/committee.' }
  for (const card of out.cards) if (card.status !== 'ok') notes[LEGACY[card.id]] = card.note ?? `${card.name} was built from your figures without AI.`
  return {
    ...out,
    analysts,
    status: { executioner: c.status.executioner, microscope: c.status.customer, forge: c.status.positioning, pricing: c.status.pricing, judge: 'not_run' },
    notes,
    judge: null,
  }
}
