/*
 * Records the demo cache: runs the real council, panel and committee once, through the live AI (server/.env), on the
 * Chennai cloud kitchen fixture, and saves their answers to cache/chennai-cloud-kitchen.json (see demo-cache.js).
 *
 *   cd server && node src/features/model/cache/generate.mjs
 *
 * Re-run it when a prompt, the fixture or a response shape changes. It refuses to write a file in which any agent
 * fell back or was skipped, so the cache only ever holds complete live AI answers.
 *
 * The panel exception: the audience library (audiences/kitchen.json) has no sourced values yet, so the live panel
 * would be skipped. For the saved demo only, the panel runs on the ILLUSTRATIVE profiles below. They are hand-set
 * placeholders, not research: they never go into audiences/, and the saved panel's label says what they are.
 */
import 'dotenv/config'
import { readFileSync, writeFileSync } from 'node:fs'
import { completeJSON } from '../../../lib/llm.js'
import { cleanContext, deepClean, founderPrice, str } from '../validate.js'
import { committee } from '../agents.js'
import { callAgent } from '../run.js'
import { legacyView, runCouncil } from '../council.js'
import { runPanel, PANEL_LABEL } from '../panel.js'
import { sameFamily } from '../committee.js'
import { CommitteeOut, CouncilOut, PanelOut } from '../contract.js'
import { issuesOf } from '../schemas.js'

const SCENARIO = 'chennai-cloud-kitchen'
const OUT = new URL(`./${SCENARIO}.json`, import.meta.url)
const fixture = JSON.parse(readFileSync(new URL('../fixtures/chennai-cloud-kitchen.json', import.meta.url), 'utf8'))
const template = fixture.template
const ctx = cleanContext(fixture)
const complete = (opts) => completeJSON(opts)

const ILLUSTRATIVE_SOURCE = 'ILLUSTRATIVE, not sourced: hand-set placeholder for the saved demo only'
/** Ranges in rupees per month (income, spend on ordered meals) and orders per month. Placeholders, see above. */
const ILLUSTRATIVE_LIBRARY = [
  { id: 'late_shift_it_t1', name: 'Late-shift IT professional (Tier 1)', income: [80000, 180000], monthly_spend: [3000, 7000], purchase_frequency: [12, 25], current_alternative: 'Restaurant meals on Swiggy or Zomato, office canteen', pays_today: 250, price_sensitivity: 'medium', source: ILLUSTRATIVE_SOURCE },
  { id: 'working_couple_t1', name: 'Working couple (Tier 1)', income: [120000, 250000], monthly_spend: [4000, 9000], purchase_frequency: [10, 20], current_alternative: 'Cooking at home, restaurant delivery on busy days', pays_today: 350, price_sensitivity: 'low', source: ILLUSTRATIVE_SOURCE },
  { id: 'hostel_student', name: 'Hostel student', income: [8000, 20000], monthly_spend: [1200, 3000], purchase_frequency: [6, 15], current_alternative: 'Hostel mess, street food', pays_today: 150, price_sensitivity: 'high', source: ILLUSTRATIVE_SOURCE },
  { id: 'family_weekend_t1', name: 'Family ordering on weekends (Tier 1)', income: [90000, 200000], monthly_spend: [2500, 6000], purchase_frequency: [4, 8], current_alternative: 'Weekend restaurant orders, eating out', pays_today: 600, price_sensitivity: 'medium', source: ILLUSTRATIVE_SOURCE },
]

const check = (name, schema, data) => {
  const r = schema.safeParse(data)
  if (!r.success) throw new Error(`${name} does not match its contract: ${issuesOf(r.error)}`)
  return r.data
}

// 1. council, exactly as POST /council builds a live answer
const run = await runCouncil(ctx, template, { complete })
if (!run.complete) throw new Error(`Not saved: council agents skipped: ${run.agents.filter((a) => !a.ok).map((a) => `${a.agent} (${a.error})`).join(', ')}`)
const council = check('council', CouncilOut, legacyView({ ...run, mode: 'ai' }, template))
console.log('council: 4 of 4 analysts answered')

// 2. panel on the illustrative profiles, weighted by the Customer Microscope's picks
const picks = (council.council.customer?.profiles ?? []).map(({ id, weight }) => ({ id, weight }))
const panelRun = await runPanel(ctx, founderPrice(ctx), { template, complete, profiles: picks.length ? picks : undefined, library: ILLUSTRATIVE_LIBRARY })
if (panelRun.status !== 'ok') throw new Error(`Not saved: panel skipped: ${panelRun.note}`)
const panel = check('panel', PanelOut, { ...panelRun, mode: 'ai', label: `${PANEL_LABEL} Buyers were built from ILLUSTRATIVE audience profiles (hand-set placeholders, not sourced data).` })
console.log(`panel: ${panel.valid} of ${panel.seats} interviews valid`)

// 3. committee, exactly as POST /committee builds a live answer
const { out, meta } = await callAgent(committee, { ...ctx, council: deepClean(council.council, 4), panel: deepClean(panel, 3) }, { complete })
const providers = council.agents.filter((a) => a.ok).map((a) => `${a.provider}:${a.model}`)
const family = providers.some((p) => sameFamily(str(p, 80), `${meta.provider}:${meta.model}`))
const committeeOut = check('committee', CommitteeOut, {
  ...out,
  judge: { provider: meta.provider, model: meta.model },
  sameFamilyAsCouncil: family,
  notes: family ? ['The judge runs on the same model family as the council. Its checks come from its own role and the verdict cap in code, not from a second model.'] : [],
  mode: 'ai',
})
console.log(`committee: ${committeeOut.verdict} (model said ${committeeOut.model_verdict}, cap ${committeeOut.max_verdict})`)

const file = {
  _note: 'Saved AI answers for the Chennai cloud kitchen demo, served by demo-cache.js only when the live AI cannot answer and the request matches `match`. Recorded from a real AI run by cache/generate.mjs on fixtures/chennai-cloud-kitchen.json. Every figure inside is an AI guess on sample assumptions, not market data. The panel ran on ILLUSTRATIVE audience profiles (hand-set placeholders), as its label says.',
  scenario: SCENARIO,
  generatedAt: new Date().toISOString(),
  generatedBy: { council: providers, committee: `${meta.provider}:${meta.model}`, prompt_version: run.agents[0]?.prompt_version ?? null },
  match: {
    template,
    city: ctx.idea.city,
    name: ctx.idea.name,
    assumptions: Object.fromEntries(ctx.assumptions.map((a) => [a.key, a.likely])),
    decisions: { price_multiplier: fixture.context.decisions.price_multiplier, marketing_per_month_inr: fixture.context.decisions.marketing_per_month_inr, capital_inr: fixture.context.decisions.capital_inr },
  },
  council,
  panel,
  committee: committeeOut,
}
writeFileSync(OUT, JSON.stringify(file, null, 2) + '\n')
console.log(`wrote ${OUT.pathname}`)
