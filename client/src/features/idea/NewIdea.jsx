import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Loader2, Check, Sparkles } from 'lucide-react'
import { Card, Button, Badge, Segmented, cx } from '@/components/ui/index.jsx'
import { useVenture } from '@/lib/venture.jsx'
import { TEMPLATES, fromTemplate, guessTemplate } from '@/lib/sim/templates.js'
import { buildModel } from '../model-api/api.js'
import { draftToScreen } from '../model-api/adapters.js'

const KINDS = ['Let AI decide', 'Local B2C', 'D2C product', 'Simple SaaS']
const STEPS = ['Reading the idea', 'Drafting assumptions as ranges', 'Looking for competitors', 'Running 2,000 simulations']

/** Accept only sane numbers from the AI; anything else keeps the template's value. */
function merge(template, draft) {
  const got = Object.fromEntries((draft?.assumptions || []).map((a) => [a.key, a]))
  const assumptions = template.assumptions.map((base) => {
    const d = got[base.key]
    const nums = d && [d.low, d.likely, d.high].map(Number)
    const ok = nums && nums.every(Number.isFinite) && nums[0] >= 0 && nums[0] <= nums[1] && nums[1] <= nums[2] && (base.unit !== '%' || nums[2] <= 1)
    const source = ['benchmark', 'user', 'sample'].includes(d?.source) ? d.source : 'ai'
    return ok
      ? { ...base, low: nums[0], likely: nums[1], high: nums[2], source, note: String(d.note || ({ benchmark: 'From a published benchmark', sample: 'Sample figure — replace it.' }[source] ?? 'AI estimate')).slice(0, 160), ...(d.url ? { url: d.url } : {}), ...(d.quote ? { quote: d.quote } : {}) }
      : { ...base, source: 'sample', note: `Starting figure from the ${template.name.toLowerCase()} sample — replace it.` }
  })
  return { assumptions, ok: assumptions.filter((a) => a.source !== 'sample').length }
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
  const [review, setReview] = useState(null) // { template, ai, meta } while the founder checks what the AI understood
  const [answers, setAnswers] = useState({})

  const openSample = (t) => { create(fromTemplate(t)); nav('/app') }

  async function draft(e) {
    e.preventDefault()
    if (idea.trim().length < 15) return
    const template = kind === KINDS[0] ? guessTemplate(idea) : TEMPLATES.find((t) => t.kind === kind)
    setStep(0)
    const tick = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 2)), 1400)
    let ai = null, meta = ''
    try {
      // F1 model builder: benchmark bands are enforced by the server, so the figures that come back are already clamped
      const res = await buildModel({ idea: idea.trim(), city: city.trim(), template: template.id })
      ai = draftToScreen(res.data); meta = `${res.meta.provider} · ${res.meta.model}`
    } catch { /* no AI key: fall back to the closest sample */ }
    clearInterval(tick)
    setStep(STEPS.length - 1)
    setAnswers({})
    setReview({ template, ai, meta })
  }

  /** Builds the venture from the draft plus the founder's answers. An answered question is the founder's own figure. */
  function finish(useAnswers) {
    const { template, ai, meta } = review
    const { assumptions: merged, ok } = merge(template, ai)
    const typed = useAnswers ? Object.fromEntries(Object.entries(answers).map(([k, v]) => [k, Number(String(v).replace(/[,\s₹]/g, ''))]).filter(([, v]) => Number.isFinite(v) && v > 0)) : {}
    const assumptions = merged.map((a) => (typed[a.key] ? { ...a, low: typed[a.key], likely: typed[a.key], high: typed[a.key], source: 'user', note: 'Your answer.' } : a))
    const capital = typed.capital ?? ai?.capital ?? null
    const marketing = ai?.marketing ?? null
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
    if (capital) v.levers = { ...v.levers, capital }
    if (marketing !== null) v.levers = { ...v.levers, marketing }
    setNote(v.drafted)
    create(v); nav('/app/assumptions')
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
            <Button size="lg" disabled={busy || idea.trim().length < 15}>{busy && !review ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />} Draft the assumptions</Button>
            {idea.trim().length > 0 && idea.trim().length < 15 && <span className="text-[13px] text-ink-3">A little more detail, please.</span>}
          </div>
        </form>

        {busy && (
          <ol className="mt-6 space-y-2 border-t border-rule pt-5">
            {STEPS.map((s, i) => (
              <li key={s} className={cx('flex items-center gap-3 text-[13.5px] transition-opacity', i > step && 'opacity-35')}>
                <span className={cx('grid size-5 place-items-center rounded-full', i < step || (i === step && note) ? 'bg-ink text-white' : 'shadow-[inset_0_0_0_1.5px_var(--color-rule-2)]')}>
                  {i < step || (i === step && note) ? <Check size={11} strokeWidth={3} /> : i === step && !review ? <Loader2 size={11} className="animate-spin" /> : null}
                </span>
                {s}
              </li>
            ))}
            {note && <li className="pt-1 text-[12.5px] text-ink-3">{note}</li>}
          </ol>
        )}
        {review && <Understood review={review} answers={answers} setAnswers={setAnswers} onUse={() => finish(true)} onSkip={() => finish(false)} />}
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

const LABEL = Object.fromEntries(TEMPLATES[0].assumptions.map((a) => [a.key, a.label]))
const keyLabel = (k) => ({ capital: 'Money to start', marketing: 'Marketing per month' }[k] ?? LABEL[k] ?? k)
const money = (v) => `₹${Math.round(v).toLocaleString('en-IN')}`
const showValue = (k, v) => (['platformFee', 'churn', 'referral'].includes(k) ? `${+(v * 100).toFixed(1)}%` : ['marketSize', 'capacity', 'ordersPerCustomer'].includes(k) ? v.toLocaleString('en-IN') : money(v))

/** "Here's what I understood": the founder's own numbers with their words, the sourced ones, and at most two questions. */
function Understood({ review, answers, setAnswers, onUse, onSkip }) {
  const { ai, template } = review
  const stated = ai?.stated ?? []
  const sourced = (ai?.assumptions ?? []).filter((a) => a.source === 'benchmark')
  const guesses = (ai?.assumptions ?? []).filter((a) => a.source === 'ai').length
  const samples = (ai?.assumptions ?? []).filter((a) => a.source === 'sample').length
  const questions = ai?.questions ?? [
    { key: 'price', ask: 'What will you charge for one sale?', unit: '₹' },
    { key: 'capital', ask: 'How much money can you put in at launch?', unit: '₹' },
  ]
  return (
    <section aria-labelledby="understood-title" className="mt-6 border-t border-rule pt-5">
      <h3 id="understood-title" className="text-[18px] tracking-[-.02em]">Here's what I understood</h3>
      {!ai && <p className="mt-1 text-[13px] text-ink-3">No AI available, so this starts from the {template.name.toLowerCase()} sample. Your answers below still count as your own numbers.</p>}

      {stated.length > 0 && (
        <ul className="mt-3 space-y-2">
          {stated.map((f) => (
            <li key={f.key} className="flex flex-wrap items-baseline gap-2 text-[13.5px]">
              <Badge tone="up">You said</Badge>
              <span className="font-medium">{keyLabel(f.key)}</span>
              <span className="num">{showValue(f.key, f.value)}{f.converted && <span className="text-ink-3"> a month</span>}</span>
              <span className="text-ink-3">“{f.quote}”</span>
            </li>
          ))}
        </ul>
      )}
      {ai?.mode === 'fallback' && <p className="mt-1 text-[13px] text-ink-3">The AI was not available, so I could not read the numbers in your description. Answer below and they count as your own.</p>}
      {ai?.mode !== 'fallback' && ai && stated.length === 0 && <p className="mt-2 text-[13px] text-ink-3">Your description has no numbers in it, so every figure below is an estimate until you answer.</p>}

      {ai && (
        <p className="mt-3 text-[13px] text-ink-2">
          {sourced.length > 0 && <>{sourced.length} from published benchmarks{sourced.some((a) => a.url) && <> ({sourced.filter((a) => a.url).map((a, i) => <a key={a.key} href={a.url} target="_blank" rel="noreferrer" className="underline decoration-rule-2 underline-offset-2 hover:text-ink">{i ? ', ' : ''}{keyLabel(a.key).toLowerCase()}</a>)})</>}; </>}
          {guesses > 0 && <>{guesses} AI estimate{guesses === 1 ? '' : 's'}, labelled as guesses. </>}
          {samples > 0 && <>{samples} sample figure{samples === 1 ? '' : 's'} from a similar business (the AI was not available). </>}
          Guesses and samples count for little in the Evidence Score until you test them.
        </p>
      )}

      {questions.length > 0 && (
        <div className="mt-4 grid gap-3">
          <p className="text-[12px] uppercase tracking-[.08em] text-ink-3">Only you know {questions.length === 1 ? 'this' : 'these'}</p>
          {questions.map((q) => (
            <label key={q.key} className="grid gap-1.5 text-[13.5px]">
              <span>{q.ask} <span className="text-ink-3">({q.unit})</span></span>
              <input
                inputMode="decimal" value={answers[q.key] ?? ''} onChange={(e) => setAnswers((a) => ({ ...a, [q.key]: e.target.value }))}
                placeholder="Leave empty to keep the estimate"
                className="h-10 w-full max-w-[280px] rounded-full bg-sheet px-4 text-[14px] shadow-[inset_0_0_0_1px_var(--color-rule-2)] outline-none placeholder:text-ink-3 focus:shadow-[inset_0_0_0_1.5px_var(--color-ink)]"
              />
            </label>
          ))}
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <Button onClick={onUse}>Use this and simulate <ArrowRight size={15} /></Button>
        <Button variant="ghost" onClick={onSkip}>Skip the questions</Button>
      </div>
    </section>
  )
}
