import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Crosshair, Microscope, Swords, Tag, Gavel, Sparkles, Loader2, ArrowRight, Check } from 'lucide-react'
import { Card, Badge, Button, cx } from '@/components/ui/index.jsx'
import { useVenture, pct } from '@/lib/venture.jsx'
import { monteCarlo } from '@/lib/sim/engine.js'
import { aiContext } from '@/lib/sim/context.js'
import { verdictOf, compareStrategies, failureAnalysis, councilFromFigures, capVerdict } from '@/lib/sim/next.js'
import { api } from '@/lib/api.js'

const ANALYSTS = [
  { id: 'executioner', name: 'The Executioner', role: 'Finds the assumption that kills you, and the test that would prove it', icon: Crosshair },
  { id: 'microscope', name: 'Customer Microscope', role: 'Names exactly who buys, and how often', icon: Microscope },
  { id: 'forge', name: 'Positioning Forge', role: 'Names the real alternatives you are up against', icon: Swords },
  { id: 'pricing', name: 'Pricing Adversary', role: 'Attacks your price and proposes three to test', icon: Tag },
]

/** Accept the AI's council only if it has the right shape; otherwise keep the figures-based one. */
function valid(c) {
  return c && c.analysts && ANALYSTS.every((a) => c.analysts[a.id]?.headline) && c.judge?.verdict && c.judge?.memo
}

export default function Council() {
  const { venture, results, update } = useVenture()
  const nav = useNavigate()
  const [live, setLive] = useState(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  const extras = useMemo(() => (venture ? { strategies: compareStrategies(venture), failures: failureAnalysis(venture) } : null),
    [venture?.assumptions, venture?.levers, venture?.shocks]) // eslint-disable-line react-hooks/exhaustive-deps
  const cached = useMemo(() => (venture && results && extras ? councilFromFigures(venture, results, extras) : null), [venture, results, extras])
  useEffect(() => { setLive(null); setNote('') }, [venture?.id])

  const council = live || cached
  const pricePoints = useMemo(() => council?.analysts.pricing.prices?.map((p) => ({ ...p, survival: monteCarlo(venture, { runs: 2000, seed: 7, levers: { ...venture.levers, priceMult: p.mult } }).survival })) || [],
    [council, venture?.assumptions, venture?.levers.marketing, venture?.levers.capital]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!venture || !results || !council) return null

  const engine = verdictOf(results)
  const judged = capVerdict(council.judge.verdict, engine.id)
  const capped = judged !== council.judge.verdict
  const ex = council.analysts.executioner
  const planned = venture.experiments.some((x) => x.key === ex.assumption && x.status !== 'done')

  async function convene() {
    setBusy(true); setNote('')
    try {
      const res = await api('/model/council', { method: 'POST', body: { input: { ...aiContext(venture, results), engine_verdict: engine.id, strategies: extras.strategies.rows.map((r) => ({ name: r.label, survival: Math.round(r.survival * 100) / 100 })), failure_causes: extras.failures.causes } } })
      const { analysts = {}, judge, status = {}, notes = {} } = res.data || {}
      // An analyst that couldn't answer keeps the figures-based card, marked as such.
      const data = {
        analysts: Object.fromEntries(ANALYSTS.map((a) => [a.id, status[a.id] === 'ok' ? { ...analysts[a.id], live: true } : { ...cached.analysts[a.id], skipped: notes[a.id] }])),
        judge: judge ? { ...judge, verdict: judge.proposed || judge.verdict, live: true } : { ...cached.judge, skipped: notes.judge },
      }
      if (!valid(data)) throw new Error('shape')
      // the AI may not invent price numbers: keep the engine-tested price points
      data.analysts.pricing.prices = cached.analysts.pricing.prices
      data.analysts.executioner.assumption = venture.assumptions.some((a) => a.key === data.analysts.executioner.assumption) ? data.analysts.executioner.assumption : ex.assumption
      const by = [...new Set(Object.values(data.analysts).filter((a) => a.live).map((a) => a.model))].join(', ')
      setLive(data)
      setNote(`Analysts: ${by || 'figures only'}${judge ? ` · Judge: ${judge.model}` : ''}. Every figure comes from the simulation.`)
    } catch (e) {
      setNote(/too many/i.test(e?.message || '') ? 'Too many council runs this minute. Wait a moment and convene again.' : 'AI not available. Add GEMINI_API_KEY to server/.env. Showing the council written from the simulation figures.')
    }
    setBusy(false)
  }

  const saveMemo = () => update({ committee: { verdict: judged, memo: council.judge.memo, conditions: council.judge.conditions, at: new Date().toISOString() } })
  const saved = venture.committee?.memo === council.judge.memo

  return (
    <div className="grid gap-4">
      <div className="card-ink silk grid gap-6 p-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div>
          <p className="text-[13px] text-white/60">AI Council · {venture.name}</p>
          <h2 className="mt-3 text-[32px] leading-tight tracking-[-.035em]">AI analysts argue.<br />The simulation keeps score.</h2>
          <p className="mt-3 max-w-[54ch] text-[14px] text-white/65">Four analysts attack the idea from different sides. The investment committee then writes a verdict — and it can never be more optimistic than what the {results.mc.runs.toLocaleString('en-IN')} simulated futures support.</p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button variant="invert" onClick={convene} disabled={busy}>{busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />} {live ? 'Convene again' : 'Convene with AI'}</Button>
            <span className="text-[12px] text-white/45">{note || (venture.sample ? 'Cached for the sample — instant, no API call.' : 'Written from the simulation until you convene with AI.')}</span>
          </div>
        </div>
        <div className="self-center rounded-[18px] bg-white/[.06] p-5">
          <p className="flex items-center gap-2 text-[13px] text-white/60"><Gavel size={15} /> Engine verdict</p>
          <p className="mt-2 text-[34px] leading-none tracking-[-.04em]">{engine.id}</p>
          <p className="mt-3 text-[13px] text-white/60">{engine.why}</p>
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
              {s.live && <div className="mt-3"><Badge tone="warn">AI guess, please confirm</Badge></div>}
              {s.skipped && <p className="mt-3 text-[12px] text-ink-3">This analyst couldn't answer, so this card is written from the simulation figures.</p>}
              <p className="mt-4 text-[17px] leading-snug tracking-[-.01em]">{s.headline}</p>
              {s.answer && <p className="mt-2 text-[13px] text-ink-2">{s.answer}</p>}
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
          <p className="mt-3 text-[36px] leading-none tracking-[-.045em]">{judged}</p>
          {capped && <p className="mt-2 text-[12px] text-ink-3">The judge said “{council.judge.verdict}”. Capped at the engine’s verdict.</p>}
        </div>
        <div>
          <p className="text-[16px] leading-relaxed">{council.judge.memo}</p>
          {council.judge.flagged && <p className="mt-2 text-[12px] text-ink-3">The judge ran on the same model family as the analysts. Add GROQ_API_KEY so it checks their work independently.</p>}
          {council.judge.questionYouCantAnswer && (
            <p className="mt-4 text-[13.5px]"><span className="text-ink-3">The question you can't answer yet: </span>{council.judge.questionYouCantAnswer}</p>
          )}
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
    </div>
  )
}
