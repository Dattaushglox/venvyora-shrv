import { useEffect, useState } from 'react'
import { FlaskConical, Plus, Check, Clock, IndianRupee, Trash2, Sparkles, Loader2 } from 'lucide-react'
import { Card, CardHead, Badge, Button, Empty, cx } from '@/components/ui/index.jsx'
import { useVenture, pct, fmtValue, lakh } from '@/lib/venture.jsx'
import { EvidenceMeter } from '@/components/venture/charts.jsx'
import { EXPERIMENTS } from '@/lib/sim/templates.js'
import { riskiest } from '@/lib/sim/explain.js'
import { experimentIdeas, modelContext } from '../model-api/api.js'
import { ideasByKey } from '../model-api/adapters.js'

const SAID = { user: 'your estimate', ai: 'an AI guess', benchmark: 'a benchmark', sample: 'a sample figure' }
const toShow = (a, v) => (a.unit === '%' ? +(v * 100).toFixed(2) : v)
const fromShow = (a, v) => (a.unit === '%' ? v / 100 : v)

function Experiment({ x, a, onRecord, onRemove }) {
  const [val, setVal] = useState('')
  const e = EXPERIMENTS[x.key]
  const ai = x.ai // the AI's own test idea, if the founder asked for one before planning
  const done = x.status === 'done'
  return (
    <Card className={cx('flex flex-col', done && 'bg-wash')}>
      <div className="flex items-start gap-3">
        <span className={cx('grid size-9 shrink-0 place-items-center rounded-full', done ? 'bg-[#e8f2ec] text-up' : 'bg-ink text-white')}>{done ? <Check size={16} /> : <FlaskConical size={15} />}</span>
        <div className="min-w-0 flex-1">
          <p className="text-[14.5px] font-medium">{e.title}</p>
          <p className="text-[12.5px] text-ink-3">Tests: {a.label}</p>
        </div>
        {!done && <button onClick={onRemove} className="text-ink-3 hover:text-down" aria-label="Remove experiment"><Trash2 size={15} /></button>}
      </div>
      <p className="mt-3 text-[13px] leading-relaxed text-ink-2">{ai ? ai.test : e.how}</p>
      <div className="mt-3 flex flex-wrap gap-2 text-[12px]">
        {ai && <Badge tone="warn">AI idea</Badge>}
        <Badge tone="soft"><IndianRupee size={11} />{(ai ? ai.costInr : e.cost) ? (ai ? ai.costInr : e.cost).toLocaleString('en-IN') : 'free'}</Badge>
        <Badge tone="soft"><Clock size={11} />{ai ? ai.durationDays : e.days} day{(ai ? ai.durationDays : e.days) > 1 ? 's' : ''}</Badge>
        <Badge tone="soft">Pass: {ai ? ai.passIf : e.pass}</Badge>
      </div>
      <div className="mt-auto pt-4">
        {done ? (
          <div className="rounded-[14px] bg-sheet p-3 text-[13px] shadow-[inset_0_0_0_1px_var(--color-rule)]">
            Measured <b className="num font-medium">{fmtValue(a, x.observed)}</b> (assumed {fmtValue(a, x.assumed)}).
            <span className="block text-ink-3">Survival {pct(x.before.survival)} → {pct(x.after?.survival ?? x.before.survival)} · Evidence {x.before.evidence}% → {x.after?.evidence ?? x.before.evidence}%</span>
          </div>
        ) : (
          <form onSubmit={(ev) => { ev.preventDefault(); const n = Number(val); if (Number.isFinite(n) && n >= 0 && val !== '') onRecord(fromShow(a, n)) }} className="flex items-end gap-2">
            <label className="flex-1">
              <span className="text-[12px] text-ink-3">{e.metric}</span>
              <span className="mt-1 flex h-10 items-center gap-1 rounded-full bg-sheet px-4 shadow-[inset_0_0_0_1px_var(--color-rule-2)] focus-within:shadow-[inset_0_0_0_1.5px_var(--color-ink)]">
                {a.unit === '₹' && <span className="text-ink-3">₹</span>}
                <input inputMode="decimal" value={val} onChange={(ev) => setVal(ev.target.value)} placeholder={String(toShow(a, a.likely))} className="num w-full bg-transparent text-[14px] outline-none placeholder:text-ink-3" />
                {a.unit === '%' && <span className="text-ink-3">%</span>}
              </span>
            </label>
            <Button type="submit" disabled={!val}>Record result</Button>
          </form>
        )}
      </div>
    </Card>
  )
}

export default function Validation() {
  const { venture, results, update, stale } = useVenture()
  // once the simulation has re-run after a recorded result, store the "after" figures on that experiment
  const pending = !stale && venture?.experiments.find((x) => x.status === 'done' && !x.after)
  useEffect(() => {
    if (pending && results) update((v) => ({ experiments: v.experiments.map((x) => (x.id === pending.id ? { ...x, after: { survival: results.mc.survival, evidence: results.evidence } } : x)) }))
  }, [pending?.id, results]) // eslint-disable-line react-hooks/exhaustive-deps
  const [ideas, setIdeas] = useState({})
  const [ideaBusy, setIdeaBusy] = useState(false)
  const [ideaNote, setIdeaNote] = useState('')
  if (!venture || !results) return null
  const byKey = Object.fromEntries(venture.assumptions.map((a) => [a.key, a]))
  const planned = new Set(venture.experiments.filter((x) => x.status !== 'done').map((x) => x.key))
  const suggest = riskiest(venture, results.sens, 4).filter((r) => !planned.has(r.key))
  const exps = venture.experiments

  const plan = (key) => update((v) => ({ experiments: [{ id: `${key}-${Date.now()}`, key, status: 'planned', createdAt: new Date().toISOString(), ...(ideas[key] ? { ai: ideas[key] } : {}) }, ...v.experiments] }))
  async function askAI() {
    setIdeaBusy(true); setIdeaNote('')
    try {
      const res = await experimentIdeas(modelContext(venture, results), suggest.map((r) => r.key).slice(0, 3))
      setIdeas((cur) => ({ ...cur, ...ideasByKey(res) }))
      setIdeaNote(`${res.experiments.length} test idea${res.experiments.length === 1 ? '' : 's'} from the AI. Each costs under ₹8,000 and takes a week or less.`)
    } catch { setIdeaNote('AI not available. The standard tests below still work.') }
    setIdeaBusy(false)
  }
  const record = (x, observed) => update((v) => ({
    assumptions: v.assumptions.map((a) => (a.key === x.key
      ? { ...a, low: observed * 0.92, likely: observed, high: observed * 1.08, source: 'test', note: `Measured: ${EXPERIMENTS[a.key].title.toLowerCase()}.` }
      : a)),
    experiments: v.experiments.map((e) => (e.id === x.id
      ? { ...e, status: 'done', observed, assumed: byKey[x.key].likely, before: { survival: results.mc.survival, evidence: results.evidence }, doneAt: new Date().toISOString() }
      : e)),
  }))
  const totalCost = exps.filter((x) => x.status !== 'done').reduce((s, x) => s + (x.ai?.costInr ?? EXPERIMENTS[x.key].cost), 0)

  return (
    <div className="grid gap-4 xl:grid-cols-[340px_minmax(0,1fr)]">
      <div className="grid content-start gap-4">
        <div className="card-ink silk p-6">
          <p className="text-[13px] text-white/60">Your plan today</p>
          <div className="mt-4"><EvidenceMeter value={results.evidence} dark /></div>
          <p className="mt-4 text-[13px] leading-relaxed text-white/60">Each assumption counts by how much it moves the outcome. Tested facts count fully, benchmarks 60%, your estimates 30%, AI guesses 10%.</p>
        </div>
        <Card>
          <CardHead title="Test next" meta="Biggest impact × least evidence">
            <Button size="sm" variant="white" onClick={askAI} disabled={ideaBusy || !suggest.length}>{ideaBusy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} Ask the AI for test ideas</Button>
          </CardHead>
          {ideaNote && <p role="status" className="mb-2 text-[12px] text-ink-3">{ideaNote}</p>}
          <ul className="space-y-2">
            {suggest.map((r) => (
              <li key={r.key} className="flex items-center gap-3 rounded-[14px] bg-wash p-3">
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium">{r.label}</span>
                  <span className="text-[12px] text-ink-3">drives {pct(r.share)} · now {fmtValue(r.a, r.a.likely)}, {SAID[r.a.source]}</span>
                  {ideas[r.key] && <span className="mt-1 block text-[12px] text-ink-2">AI idea: {ideas[r.key].test}</span>}
                </span>
                <Button size="sm" variant="white" onClick={() => plan(r.key)}><Plus size={13} /> Plan</Button>
              </li>
            ))}
            {!suggest.length && <li className="text-[13px] text-ink-3">Nothing left to suggest — everything important is planned or tested.</li>}
          </ul>
        </Card>
      </div>

      <div className="content-start">
        <div className="mb-4 flex flex-wrap items-center gap-3 text-[13px] text-ink-2">
          <span>{exps.filter((x) => x.status !== 'done').length} planned · {exps.filter((x) => x.status === 'done').length} done</span>
          {totalCost > 0 && <span className="text-ink-3">· planned experiments cost {lakh(totalCost)} in total, against {lakh(venture.levers.capital)} at risk</span>}
        </div>
        {exps.length ? (
          <div className="grid gap-4 lg:grid-cols-2">
            {exps.map((x) => byKey[x.key] && (
              <Experiment key={x.id} x={x} a={byKey[x.key]} onRecord={(v) => record(x, v)} onRemove={() => update((v) => ({ experiments: v.experiments.filter((e) => e.id !== x.id) }))} />
            ))}
          </div>
        ) : (
          <Card className="p-8">
            <Empty title="No experiments yet" hint="Plan one from the list. Each costs a few thousand rupees and a week, and turns a guess into a fact." />
            {suggest[0] && <div className="mt-4 text-center"><Button onClick={() => plan(suggest[0].key)}><FlaskConical size={15} /> Plan “{EXPERIMENTS[suggest[0].key].title}”</Button></div>}
          </Card>
        )}
      </div>
    </div>
  )
}
