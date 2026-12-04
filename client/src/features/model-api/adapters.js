/*
 * Pure mapping between the /api/model responses and the shapes the existing screens already read.
 * No imports, so it runs in Node tests. Lives in a folder without index.js, so the feature registry ignores it.
 */


const PRETTY = (id) => String(id).replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
const ok = (council, id) => council?.status?.[id] === 'ok' && council[id]

/**
 * The /predict (or /council) response as the Council screen's { analysts, judge }.
 * Any agent the server skipped keeps the screen's own figure-based version (`cached`), so the screen is never half empty.
 * `basePrice` is the price assumption's likely value: the Pricing Adversary's prices become multipliers the engine then tests.
 */
export function councilToScreen(data, cached, basePrice) {
  const c = data?.council
  const ex = ok(c, 'executioner'), cu = ok(c, 'customer'), po = ok(c, 'positioning'), pr = ok(c, 'pricing')
  const analysts = {
    executioner: ex
      ? { headline: ex.verdict, points: [ex.finding, `Kill test: ${ex.killTest}`, `Kill line: ${ex.killLine}`, ...(ex.flaws ?? []).map((f) => `${f.kind === 'fatal' ? 'Fatal' : 'Fixable'}: ${f.flaw}`)].slice(0, 5), assumption: ex.riskiestAssumption, vote: ex.vote, fromAI: true }
      : cached.analysts.executioner,
    microscope: cu
      ? { headline: cu.verdict, points: [cu.finding, ...(cu.profiles ?? []).map((p) => `${PRETTY(p.id)}: ${p.job}`)].slice(0, 4), profiles: cu.profiles, vote: cu.vote, fromAI: true }
      : cached.analysts.microscope,
    forge: po
      ? { headline: po.verdict, points: [po.finding, `Binding constraint: ${po.bindingConstraint}`, ...(po.adjacentSurfaces ?? []).map((a) => `Possible second act (unproven): ${a.surface}`)].slice(0, 4), competitors: (data.competitors ?? []).map((x) => ({ name: x.name, note: `${x.weakness}${x.price ? ` (about ₹${x.price.toLocaleString('en-IN')})` : ''}` })), vote: po.vote, fromAI: true }
      : cached.analysts.forge,
    pricing: pr && basePrice > 0
      ? { headline: pr.verdict, points: [pr.finding, ...(pr.attacks ?? [])].slice(0, 4), prices: [['Penetration', pr.penetration], ['Value', pr.value], ['Premium', pr.premium]].map(([label, price]) => ({ label, price: Math.round(price), mult: price / basePrice })), vote: pr.vote, fromAI: true }
      : cached.analysts.pricing,
  }
  const m = data?.committee
  const judge = m ? { verdict: m.verdict ?? cached.judge.verdict, memo: m.memo, conditions: m.conditions ?? [], fromAI: true } : cached.judge
  return { analysts, judge }
}

/** How many of the four analysts and the judge actually answered, for the note under the button. */
export function answered(data) {
  const s = data?.council?.status ?? {}
  return { analysts: Object.values(s).filter((x) => x === 'ok').length, judge: Boolean(data?.committee) }
}

/** The /build response as the Idea screen's draft. Sources become the screen's tags: ai_guess -> ai, benchmark -> benchmark. */
export function draftToScreen(build) {
  if (!build) return null
  return {
    name: build.name,
    one_liner: build.oneLiner,
    unit: build.unit,
    assumptions: (build.assumptions ?? []).map((a) => ({
      key: a.key, low: a.low, likely: a.likely, high: a.high,
      source: ({ benchmark: 'benchmark', your_input: 'user', sample: 'sample' })[a.source] ?? 'ai', // a fallback's sample figures stay 'sample', never shown as AI guesses
      note: [a.note, a.flag].filter(Boolean).join(' · '),
      ...(a.url ? { url: a.url, ref: a.ref } : {}),
      ...(a.quote ? { quote: a.quote } : {}),
    })),
    competitors: (build.competitors ?? []).map((c) => ({ name: c.name, note: c.note || 'AI guess, please confirm' })),
    caveats: build.caveats ?? [],
    stated: build.stated ?? [], // [{ key, value, quote }]: the founder's own numbers, checked against their words
    questions: build.questions ?? [], // [{ key, ask, unit }]: at most two
    mode: build.mode ?? 'ai', // 'fallback' when the server built it without AI
    capital: build.capital?.founderCash ?? null,
    marketing: build.marketing?.monthlySpend ?? null,
  }
}

/** The decision report's status words in the UI kit's badge tones. Words always carry the meaning; colour is extra. */
export const AUDIT_TONE = { ok: 'up', watch: 'warn', flag: 'down', 'not assessed': 'soft' }
export const LEVEL_TONE = { High: 'up', Medium: 'warn', Low: 'down', 'Not assessed': 'soft' }
export const STANCE_TONE = { Invest: 'up', 'Test first': 'warn', Pass: 'down' }

/** The /experiments response keyed by assumption, in the fields the Validate screen shows. */
export function ideasByKey(data) {
  return Object.fromEntries((data?.experiments ?? []).map((e) => [e.assumption, { test: e.test, costInr: e.costInr, durationDays: e.durationDays, passIf: e.passIf, fromAI: true }]))
}

/** The note stored on the price assumption when the founder applies the AI buyer panel's range. */
export const aiPanelNote = (p) => `AI buyer panel (synthetic): acceptable ₹${p.low.toLocaleString('en-IN')}–₹${p.high.toLocaleString('en-IN')}, optimal ₹${p.optimal.toLocaleString('en-IN')}.`
export const AI_PANEL_NOTE_PREFIX = 'AI buyer panel'
