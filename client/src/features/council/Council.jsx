import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Crosshair, Microscope, Swords, Tag, Gavel, Sparkles, Loader2, ArrowRight, Check } from 'lucide-react'
import { Card, Badge, Button, cx } from '@/components/ui/index.jsx'
import { useVenture, pct } from '@/lib/venture.jsx'
import { monteCarlo } from '@/lib/sim/engine.js'
import { verdictOf, compareStrategies, failureAnalysis, councilFromFigures, capVerdict } from '@/lib/sim/next.js'
import DecisionReport from './DecisionReport.jsx'
import { modelContext, modelTemplate, decide, predict } from '../model-api/api.js'
import { councilToScreen, answered, STANCE_TONE } from '../model-api/adapters.js'

const ANALYSTS = [
  { id: 'executioner', name: 'The Executioner', role: 'Finds the assumption that kills you, and the test that would prove it', icon: Crosshair },
  { id: 'microscope', name: 'Customer Microscope', role: 'Names exactly who buys, and how often', icon: Microscope },
  { id: 'forge', name: 'Positioning Forge', role: 'Names the real alternatives you are up against', icon: Swords },
  { id: 'pricing', name: 'Pricing Adversary', role: 'Attacks your price and proposes three to test', icon: Tag },
]

export default function Council() {
  const { venture, results, update } = useVenture()
  const nav = useNavigate()
  const [live, setLive] = useState(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [report, setReport] = useState(null) // { data, withAgents } from the final decision engine

  const extras = useMemo(() => (venture ? { strategies: compareStrategies(venture), failures: failureAnalysis(venture) } : null),
    [venture?.assumptions, venture?.levers, venture?.shocks]) // eslint-disable-line react-hooks/exhaustive-deps
  const cached = useMemo(() => (venture && results && extras ? councilFromFigures(venture, results, extras) : null), [venture, results, extras])
  useEffect(() => { setLive(null); setNote('') }, [venture?.id])
  // the final decision from the simulation and the code checks alone; refreshed (debounced) as the founder changes the model
  useEffect(() => {
    if (!venture || !results || !extras) return undefined
    let alive = true
    const t = setTimeout(() => {
      decide(modelContext(venture, results, extras)).then((r) => alive && setReport({ data: r, withAgents: false })).catch(() => alive && setReport(null))
    }, 400)
    return () => { alive = false; clearTimeout(t) }
  }, [venture?.id, venture?.assumptions, venture?.levers, venture?.shocks]) // eslint-disable-line react-hooks/exhaustive-deps

  const council = live || cached
  const pricePoints = useMemo(() => council?.analysts.pricing.prices?.map((p) => ({ ...p, survival: monteCarlo(venture, { runs: 2000, seed: 7, levers: { ...venture.levers, priceMult: p.mult } }).survival })) || [],
    [council, venture?.assumptions, venture?.levers.marketing, venture?.levers.capital]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!venture || !results || !council) return null

  const engine = verdictOf(results) // the outcome class: what the simulation alone supports
  const judged = capVerdict(council.judge.verdict, engine.id) // the committee's vote, capped by the class
  const capped = judged !== council.judge.verdict
  // ONE investment call on this screen: the decision engine's when the server answered, otherwise the committee's capped vote
  const decision = report?.data?.decision ?? judged
  const ex = council.analysts.executioner
  const planned = venture.experiments.some((x) => x.key === ex.assumption && x.status !== 'done')

  async function convene() {
    setBusy(true); setNote('')
    try {
      const res = await predict(modelContext(venture, results, extras), modelTemplate(venture))
      const n = answered(res)
      if (n.analysts === 0 && !n.judge) throw new Error('none answered')
      const data = councilToScreen(res, cached, venture.assumptions.find((a) => a.key === 'price').likely)
      // the AI may not invent assumption keys, and its prices are only proposals: the engine tests each one below
      if (!venture.assumptions.some((a) => a.key === data.analysts.executioner.assumption)) data.analysts.executioner.assumption = ex.assumption
      setLive(data)
      setReport({ data: res.report, withAgents: true })
      setNote(`${n.analysts} of 4 analysts${n.judge ? ' and the committee' : ''} answered. Every figure comes from the simulation.${res.notes?.length ? ` ${res.notes.join(' ')}` : ''}`)
    } catch {
      setNote('AI not available — showing the council written from the simulation figures.')
    }
    setBusy(false)
  }

  const saveMemo = () => update({ committee: { verdict: judged, memo: council.judge.memo, conditions: council.judge.conditions, at: new Date().toISOString(), ...(report?.withAgents ? { decision: report.data } : {}) } })
  const saved = venture.committee?.memo === council.judge.memo

  return (
    <div className="grid gap-4">
      <div className="card-ink silk grid gap-6 p-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div>
          <p className="text-[13px] text-white/60">AI Council · {venture.name}</p>
          <h2 className="mt-3 text-[32px] leading-tight tracking-[-.035em]">AI analysts argue.<br />The simulation keeps score.</h2>
          <p className="mt-3 max-w-[54ch] text-[14px] text-white/65">Four analysts attack the idea from different sides and the investment committee votes. One decision comes out, and it can never be more optimistic than what the {results.mc.runs.toLocaleString('en-IN')} simulated futures support.</p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button variant="invert" onClick={convene} disabled={busy}>{busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />} {live ? 'Convene again' : 'Convene with AI'}</Button>
            <span className="text-[12px] text-white/45">{note || (venture.sample ? 'Cached for the sample — instant, no API call.' : 'Written from the simulation until you convene with AI.')}</span>
          </div>
        </div>
        <div className="self-center rounded-[18px] bg-white/[.06] p-5">
          <p className="flex items-center gap-2 text-[13px] text-white/60"><Gavel size={15} /> Decision</p>
          <p className="mt-2 text-[34px] leading-none tracking-[-.04em]">{decision}</p>
          <p className="mt-3 text-[13px] text-white/60">The simulation rates this <span className="text-white">{engine.id}</span>, which allows at most <span className="text-white">{engine.ceiling}</span>. {engine.advice}</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {ANALYSTS.map((a) => {
          const s = council.analysts[a.id]
          const Icon = a.icon
          return (
            <Card key={a.id} className="flex flex-col">
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-white"><Icon size={17} /></span>
                <span><span className="block text-[14.5px] font-medium">{a.name}</span><span className="text-[12px] text-ink-3">{a.role}</span></span>
              </div>
              <p className="mt-4 text-[17px] leading-snug tracking-[-.01em]">{s.headline}</p>
              {s.points?.length > 0 && (
                <ul className="mt-3 space-y-1.5 text-[13px] text-ink-2">
                  {s.points.map((p) => <li key={p} className="flex gap-2.5"><span className="mt-2 size-1 shrink-0 rounded-full bg-ink-3" />{p}</li>)}
                </ul>
              )}
              {a.id === 'pricing' && (
                <div className="mt-4 grid grid-cols-3 gap-2">
                  {pricePoints.map((p) => {
                    const on = Math.abs(p.mult - (venture.levers.priceMult ?? 1)) < 1e-6
                    return (
                      <button key={p.label} onClick={() => update((v) => ({ levers: { ...v.levers, priceMult: p.mult } }))}
                        className={cx('rounded-[14px] p-3 text-left transition', on ? 'bg-ink text-white' : 'bg-wash hover:bg-black/[.05]')}>
                        <span className={cx('block text-[11.5px]', on ? 'text-white/60' : 'text-ink-3')}>{p.label}</span>
                        <span className="num block text-[17px] tracking-[-.02em]">₹{p.price.toLocaleString('en-IN')}</span>
                        <span className={cx('num text-[12px]', on ? 'text-white/70' : p.survival >= 0.7 ? 'text-up' : p.survival >= 0.45 ? 'text-ink-2' : 'text-down')}>{pct(p.survival)} survive</span>
                      </button>
                    )
                  })}
                </div>
              )}
              <div className="mt-auto pt-4">
                {a.id === 'executioner' && (planned
                  ? <Link to="/app/validate"><Button size="sm" variant="white"><Check size={13} /> Experiment planned — open</Button></Link>
                  : <Button size="sm" variant="white" onClick={() => { update((v) => ({ experiments: [{ id: `${ex.assumption}-${Date.now()}`, key: ex.assumption, status: 'planned', createdAt: new Date().toISOString() }, ...v.experiments] })); nav('/app/validate') }}>Plan the killing test <ArrowRight size={13} /></Button>)}
                {a.id === 'microscope' && <Link to="/app/panel"><Button size="sm" variant="white">Ask the customer panel <ArrowRight size={13} /></Button></Link>}
                {a.id === 'forge' && live?.analysts.forge.competitors?.length > 0 && (
                  <Button size="sm" variant="white" onClick={() => update({ competitors: live.analysts.forge.competitors.slice(0, 5) })}>Use these competitors</Button>
                )}
                {a.id === 'forge' && !live && <Link to="/app/risks"><Button size="sm" variant="ghost">See the price-war shock <ArrowRight size={13} /></Button></Link>}
              </div>
            </Card>
          )
        })}
      </div>

      <Card className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <div>
          <p className="flex items-center gap-2 text-[13px] text-ink-3"><Gavel size={15} /> Investment committee</p>
          <p className="mt-3 text-[13px] text-ink-3">Its vote</p>
          <p className="mt-1"><Badge tone={STANCE_TONE[judged] ?? 'soft'}>{judged}</Badge></p>
          {capped && <p className="mt-2 text-[12px] text-ink-3">The judge said “{council.judge.verdict}”. Capped at what {engine.id} allows.</p>}
          <p className="mt-2 text-[12px] text-ink-3">One vote in the decision below, not a second verdict.</p>
        </div>
        <div>
          <p className="text-[16px] leading-relaxed">{council.judge.memo}</p>
          {council.judge.conditions?.length > 0 && (
            <>
              <p className="mt-4 text-[12px] uppercase tracking-[.08em] text-ink-3">Conditions before investing</p>
              <ol className="mt-2 space-y-1.5 text-[13.5px]">
                {council.judge.conditions.map((c, i) => <li key={c} className="flex gap-2.5"><span className="num text-ink-3">{i + 1}.</span>{c}</li>)}
              </ol>
            </>
          )}
          <div className="mt-5 flex gap-2">
            {saved ? <Badge tone="up"><Check size={12} /> In the investor report</Badge> : <Button onClick={saveMemo}>Put in the investor report</Button>}
            {saved && <Link to="/app/reports"><Button variant="ghost">Open report</Button></Link>}
          </div>
        </div>
      </Card>

      <DecisionReport report={report?.data} withAgents={report?.withAgents} />
    </div>
  )
}
