import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Loader2, Check, Sparkles } from 'lucide-react'
import { Card, Button, Badge, Segmented, cx } from '@/components/ui/index.jsx'
import { useVenture } from '@/lib/venture.jsx'
import { TEMPLATES, CATALOG, fromTemplate, guessTemplate } from '@/lib/sim/templates.js'
import { api } from '@/lib/api.js'

const KINDS = ['Let AI decide', 'Local B2C', 'D2C product', 'Simple SaaS']
const STEPS = ['Reading the idea', 'Drafting assumptions as ranges', 'Looking for competitors', 'Running 2,000 simulations']

/** Accept only sane numbers from the AI; anything else keeps the template's value. */
function merge(template, draft) {
  const got = Object.fromEntries((draft?.assumptions || []).map((a) => [a.key, a]))
  const assumptions = template.assumptions.map((base) => {
    const d = got[base.key]
    const nums = d && [d.low, d.likely, d.high].map(Number)
    const ok = nums && nums.every(Number.isFinite) && nums[0] >= 0 && nums[0] <= nums[1] && nums[1] <= nums[2] && (base.unit !== '%' || nums[2] <= 1)
    return ok
      ? { ...base, low: nums[0], likely: nums[1], high: nums[2], source: 'ai', note: String(d.note || 'AI estimate').slice(0, 160) }
      : { ...base, source: 'sample', note: `Starting figure from the ${template.name.toLowerCase()} sample — replace it.` }
  })
  return { assumptions, ok: assumptions.filter((a) => a.source === 'ai').length }
}

const shortName = (t) => { const w = t.replace(/^(a|an|the)\s+/i, '').split(/\s+/).slice(0, 4).join(' ').replace(/[,.;:]$/, ''); return w.charAt(0).toUpperCase() + w.slice(1) }

export default function NewIdea() {
  const { create } = useVenture()
  const nav = useNavigate()
  const [idea, setIdea] = useState('')
  const [city, setCity] = useState('')
  const [kind, setKind] = useState(KINDS[0])
  const [step, setStep] = useState(-1)
  const [note, setNote] = useState('')

  const openSample = (t) => { create(fromTemplate(t)); nav('/app') }

  async function draft(e) {
    e.preventDefault()
    if (idea.trim().length < 15) return
    const template = kind === KINDS[0] ? guessTemplate(idea) : TEMPLATES.find((t) => t.kind === kind)
    setStep(0)
    const tick = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 2)), 1400)
    let ai = null, meta = ''
    try {
      const res = await api('/ai/structured', {
        method: 'POST',
        body: {
          prompt: 'assumptions',
          input: {
            idea: idea.trim(), city: city.trim() || null, business_type: template.kind,
            assumptions_to_estimate: Object.entries(CATALOG).map(([key, c]) => ({ key, meaning: c.hint, unit: c.unit === '%' ? 'fraction 0-1' : c.unit === '₹' ? 'INR' : c.unit === '×' ? 'times per month' : 'count' })),
            reference_business: { name: template.name, values: Object.fromEntries(template.assumptions.map((a) => [a.key, a.likely])) },
          },
        },
      })
      ai = res.data; meta = `${res.provider} · ${res.model}`
    } catch { /* no AI key: fall back to the closest sample */ }
    clearInterval(tick)
    setStep(STEPS.length - 1)

    const { assumptions, ok } = merge(template, ai)
    const v = fromTemplate(template, {
      sample: false,
      name: (ai?.name || shortName(idea)).slice(0, 48),
      oneLiner: ai?.one_liner || idea.trim(),
      city: city.trim() || ai?.city || '',
      unit: ai?.unit || template.unit,
      assumptions,
      competitors: Array.isArray(ai?.competitors) && ai.competitors.length ? ai.competitors.slice(0, 5) : template.competitors.map((c) => ({ ...c, note: `${c.note} (from the sample — check it)` })),
      drafted: ai ? `Drafted by ${meta}: ${ok} of ${assumptions.length} assumptions` : `No AI available — started from the ${template.name.toLowerCase()} sample`,
    })
    setNote(v.drafted)
    setTimeout(() => { create(v); nav('/app/assumptions') }, 700)
  }

  const busy = step >= 0
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <Card className="p-7">
        <p className="text-[12px] uppercase tracking-[.08em] text-ink-3">Step 1 of 3 · describe it</p>
        <h2 className="mt-3 text-[30px] leading-tight tracking-[-.035em]">What do you want to build?</h2>
        <p className="mt-2 max-w-[56ch] text-[14px] text-ink-2">A few sentences is enough: who it is for, what you sell, and how. The AI drafts every number as a range, labelled as a guess. You check them next.</p>

        <form onSubmit={draft} className="mt-6 space-y-4">
          <textarea
            value={idea} onChange={(e) => setIdea(e.target.value)} rows={5} disabled={busy}
            placeholder="e.g. A tiffin subscription for students near Anna University — home-style lunch delivered by 1 pm, ₹2,500 a month, ordered on WhatsApp."
            className="w-full resize-none rounded-[18px] bg-sheet p-4 text-[15px] leading-relaxed shadow-[inset_0_0_0_1px_var(--color-rule-2)] outline-none placeholder:text-ink-3 focus:shadow-[inset_0_0_0_1.5px_var(--color-ink)]"
          />
          <div className="flex flex-wrap items-center gap-3">
            <input value={city} onChange={(e) => setCity(e.target.value)} disabled={busy} placeholder="City (optional)" className="h-10 w-48 rounded-full bg-sheet px-4 text-[14px] shadow-[inset_0_0_0_1px_var(--color-rule-2)] outline-none placeholder:text-ink-3 focus:shadow-[inset_0_0_0_1.5px_var(--color-ink)]" />
            <Segmented options={KINDS} value={kind} onChange={(k) => !busy && setKind(k)} />
          </div>
          <div className="flex items-center gap-3 pt-2">
            <Button size="lg" disabled={busy || idea.trim().length < 15}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />} Draft the assumptions</Button>
            {idea.trim().length > 0 && idea.trim().length < 15 && <span className="text-[13px] text-ink-3">A little more detail, please.</span>}
          </div>
        </form>

        {busy && (
          <ol className="mt-6 space-y-2 border-t border-rule pt-5">
            {STEPS.map((s, i) => (
              <li key={s} className={cx('flex items-center gap-3 text-[13.5px] transition-opacity', i > step && 'opacity-35')}>
                <span className={cx('grid size-5 place-items-center rounded-full', i < step || (i === step && note) ? 'bg-ink text-white' : 'shadow-[inset_0_0_0_1.5px_var(--color-rule-2)]')}>
                  {i < step || (i === step && note) ? <Check size={11} strokeWidth={3} /> : i === step ? <Loader2 size={11} className="animate-spin" /> : null}
                </span>
                {s}
              </li>
            ))}
            {note && <li className="pt-1 text-[12.5px] text-ink-3">{note}</li>}
          </ol>
        )}
      </Card>

      <div className="grid content-start gap-4">
        <p className="px-1 text-[13px] text-ink-2">Or open a sample startup with realistic numbers:</p>
        {TEMPLATES.map((t) => (
          <button key={t.id} onClick={() => openSample(t)} disabled={busy} className="card group flex items-start gap-4 p-5 text-left transition hover:shadow-[0_0_0_1px_var(--color-ink-3)]">
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2"><span className="text-[15px] font-medium">{t.name}</span><Badge tone="soft">{t.kind}</Badge></span>
              <span className="mt-1 block text-[13px] leading-relaxed text-ink-2">{t.oneLiner}</span>
              <span className="mt-2 block text-[12px] text-ink-3">{t.city} · sample data</span>
            </span>
            <ArrowRight size={17} className="mt-1 text-ink-3 transition group-hover:translate-x-0.5 group-hover:text-ink" />
          </button>
        ))}
      </div>
    </div>
  )
}
