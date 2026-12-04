import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Sparkles, Loader2, Factory } from 'lucide-react'
import { Card, CardHead, Badge, Button, cx } from '@/components/ui/index.jsx'
import { useVenture, lakh, pct } from '@/lib/venture.jsx'
import { Tornado } from '@/components/venture/charts.jsx'
import { SHOCKS, monteCarlo } from '@/lib/sim/engine.js'
import { api } from '@/lib/api.js'
import { aiContext } from '@/lib/sim/context.js'
import { failureAnalysis } from '@/lib/sim/next.js'
import { RunsOutFirst } from '@/components/venture/extra.jsx'

/** Deterministic pre-mortem, used when no AI key is set. Same shape as the AI one. */
function localPremortem(venture, results, shockRows) {
  const top = results.sens.rows.slice(0, 3)
  const worstShock = shockRows[0]
  return {
    story: `It is month ${results.mc.medianDeath || 18}. ${venture.name} has run out of cash. ${top[0].label} came in worse than planned, and ${top[1].label.toLowerCase()} did too. ${worstShock ? `When “${worstShock.label.toLowerCase()}” hit, there was no buffer left.` : ''}`,
    causes: top.map((r) => ({ title: `${r.label}: worse than planned`, detail: `It drives ${pct(r.share)} of the outcome. At its bad end, cash at month 24 is ${lakh(r.bad)} instead of ${lakh(results.sens.baseCash)}.` })),
    warnings: top.map((r) => `Track ${r.label.toLowerCase()} weekly from launch; act if it moves toward the bad end.`),
  }
}

export default function Risks() {
  const { venture, results } = useVenture()
  const [pm, setPm] = useState(null)
  const [writing, setWriting] = useState(false)
  const [src, setSrc] = useState('')

  const shockRows = useMemo(() => {
    if (!venture) return []
    const base = monteCarlo(venture, { runs: 800, seed: 3, shocks: [] }).survival
    return SHOCKS.map((s) => {
      const r = monteCarlo(venture, { runs: 800, seed: 3, shocks: [s.id] })
      return { ...s, survival: r.survival, delta: r.survival - base }
    }).sort((a, b) => a.delta - b.delta)
  }, [venture?.assumptions, venture?.levers]) // eslint-disable-line react-hooks/exhaustive-deps

  const failures = useMemo(() => (venture ? failureAnalysis(venture) : null), [venture?.assumptions, venture?.levers, venture?.shocks]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!venture || !results) return null
  const mc = results.mc

  async function premortem() {
    setWriting(true)
    try {
      const res = await api('/ai/structured', { method: 'POST', body: { prompt: 'premortem', input: aiContext(venture, results) } })
      setPm(res.data); setSrc(`Written by ${res.provider} · ${res.model} from the simulation results`)
    } catch {
      setPm(localPremortem(venture, results, shockRows)); setSrc('AI not available — written from the figures')
    }
    setWriting(false)
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <Card>
        <CardHead title="Assumptions that decide the outcome" meta={`Cash at month 24 is ${lakh(results.sens.baseCash)} with every assumption at its likely value. Each bar shows how far one assumption moves it.`} />
        <Tornado sens={results.sens} limit={11} />
        <p className="mt-4 text-[12.5px] text-ink-3">The top three explain {pct(results.sens.rows.slice(0, 3).reduce((s, r) => s + r.share, 0))} of the spread. <Link to="/app/validate" className="text-ink underline underline-offset-4">Test them first</Link>.</p>
      </Card>

      <div className="grid content-start gap-4">
        <Card>
          <CardHead title="Shocks, one at a time" meta="How much each event lowers the chance of surviving three years" />
          <ul className="divide-y divide-rule">
            {shockRows.map((s) => (
              <li key={s.id} className="flex items-center gap-3 py-2.5 text-[13px]">
                <span className="min-w-0 flex-1">{s.label}</span>
                <span className="num w-12 text-right text-ink-3">{pct(s.survival)}</span>
                <Badge tone={s.delta < -0.1 ? 'down' : s.delta < -0.02 ? 'warn' : s.delta > 0.02 ? 'up' : 'soft'}>
                  <span className="num">{s.delta >= 0 ? '+' : '−'}{Math.abs(Math.round(s.delta * 100))} pts</span>
                </Badge>
              </li>
            ))}
          </ul>
          <Link to="/app/simulate" className="mt-3 inline-block text-[12.5px] text-ink-3 underline underline-offset-4 hover:text-ink">Combine shocks in the stress lab</Link>
        </Card>

        <Card>
          <CardHead title="Resource bottlenecks" meta="Where demand outgrows what you can deliver" />
          <div className="flex items-start gap-4">
            <span className={cx('grid size-11 shrink-0 place-items-center rounded-full', mc.bottleneck.share > 0.25 ? 'bg-[#f8eedf] text-warn' : 'bg-wash text-ink-3')}><Factory size={18} /></span>
            {mc.bottleneck.share > 0
              ? <p className="text-[13.5px] leading-relaxed">In <b className="num font-medium">{pct(mc.bottleneck.share)}</b> of futures, demand passes capacity, first around <b className="font-medium">month {mc.bottleneck.firstMonth}</b>. Orders beyond capacity are lost, so growth stalls exactly when it should pay off. Plan the next step of capacity before then.</p>
              : <p className="text-[13.5px] leading-relaxed text-ink-2">Demand stays within capacity in every simulated future. If growth beats the plan, check this again.</p>}
          </div>
        </Card>
      </div>

      <Card>
        <CardHead title="What runs out first" meta={`The first limit each of ${failures.runs.toLocaleString('en-IN')} futures hits`} />
        <RunsOutFirst failures={failures} />
      </Card>
      <Card>
        <CardHead title="Why futures die" meta={failures.dead ? `${failures.dead.toLocaleString('en-IN')} of ${failures.runs.toLocaleString('en-IN')} futures run out of cash` : 'No future runs out of cash'} />
        {failures.causes.length ? (
          <ul className="space-y-3">
            {failures.causes.map((c) => (
              <li key={c.key}>
                <div className="flex justify-between text-[13px]"><span>{c.label}</span><span className="num text-ink-3">{pct(c.share)}</span></div>
                <div className="mt-1.5 h-[5px] rounded-full bg-rule"><div className="h-full rounded-full bg-down/80" style={{ width: pct(c.share) }} /></div>
              </li>
            ))}
          </ul>
        ) : <p className="text-[13px] text-ink-3">Nothing to explain: every simulated future keeps its cash.</p>}
        <p className="mt-4 text-[11.5px] text-ink-3">Each failed future is classified from its own path: a competitor shock before it died, a capacity cap first, the reachable market used up, revenue under half of costs, or simply costs outrunning revenue.</p>
      </Card>

      <div className="card-ink silk p-6 xl:col-span-2">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[15px]">Pre-mortem</span>
          <span className="text-[13px] text-white/50">Imagine it failed. Why?</span>
          <Button variant="invert" className="ml-auto" onClick={premortem} disabled={writing}>
            {writing ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />} {pm ? 'Write again' : 'Write the pre-mortem'}
          </Button>
        </div>
        {pm ? (
          <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <div>
              <p className="text-[18px] leading-snug tracking-[-.01em]">{pm.story}</p>
              <p className="mono mt-4 text-[11px] text-white/40">{src}</p>
            </div>
            <div className="space-y-3">
              {pm.causes?.map((c) => (
                <div key={c.title} className="rounded-[14px] bg-white/[.06] p-3.5"><p className="text-[13.5px] font-medium">{c.title}</p><p className="mt-1 text-[12.5px] text-white/60">{c.detail}</p></div>
              ))}
              {pm.warnings?.length > 0 && <ul className="space-y-1 pt-1 text-[12.5px] text-white/70">{pm.warnings.map((w) => <li key={w}>— {w}</li>)}</ul>}
            </div>
          </div>
        ) : <p className="mt-4 max-w-[60ch] text-[13.5px] text-white/60">The AI reads the simulation — never invents numbers — and writes the most likely story of how this business dies, with the early warning signs to watch.</p>}
      </div>
    </div>
  )
}
