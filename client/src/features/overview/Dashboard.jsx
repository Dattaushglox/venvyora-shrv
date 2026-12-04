import { Link, useNavigate } from 'react-router-dom'
import { ArrowUpRight, FlaskConical, Gauge, Lightbulb, Users, Factory } from 'lucide-react'
import { Card, CardHead, Badge, Button, Circle, cx } from '@/components/ui/index.jsx'
import { useVenture, lakh, pct, monthLabel } from '@/lib/venture.jsx'
import { FanChart, Tornado, EvidenceMeter } from '@/components/venture/charts.jsx'
import { verdict, riskiest } from '@/lib/sim/explain.js'
import { EXPERIMENTS } from '@/lib/sim/templates.js'

function Hero({ venture, results }) {
  const v = verdict(results)
  return (
    <div className="card-ink silk flex flex-col p-6">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[14px] text-white/70">{venture.name}{venture.city && ` · ${venture.city}`}</span>
        {venture.sample && <Badge tone="soft" className="!bg-white/10 !text-white/70 !shadow-none">sample data</Badge>}
        <Badge tone={v.tone} className="ml-auto">{v.word}</Badge>
      </div>
      <div className="mt-6 flex items-end gap-4">
        <span className="num text-[76px] leading-[.85] tracking-[-.06em]">{pct(results.mc.survival)}</span>
        <span className="max-w-[24ch] pb-1 text-[14px] leading-snug text-white/70">chance this business never runs out of cash in three years</span>
      </div>
      <p className="mt-4 text-[13.5px] text-white/60">{v.detail}</p>
      <div className="-mx-2 mt-4 flex-1"><FanChart months={results.mc.months} height={170} dark /></div>
      <p className="mono mt-2 text-[11px] text-white/40">{results.mc.runs.toLocaleString('en-IN')} simulated futures · 36 months · in-browser engine</p>
    </div>
  )
}

function Scenarios({ results }) {
  return (
    <Card className="flex flex-col">
      <CardHead title="Three futures" meta="Every assumption at its bad, likely or good end">
        <Link to="/app/simulate" className="text-ink-3 hover:text-ink" aria-label="Open the simulator"><ArrowUpRight size={16} /></Link>
      </CardHead>
      <ul className="flex flex-1 flex-col divide-y divide-rule">
        {[...results.scenarios].reverse().map((s) => (
          <li key={s.id} className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 py-3 first:pt-0 last:pb-0">
            <span className="flex items-center gap-2 text-[14px] font-medium">
              <i className={cx('size-2 rounded-full', s.id === 'good' ? 'bg-up' : s.id === 'bad' ? 'bg-down' : 'bg-ink')} />{s.label}
            </span>
            <span className={cx('num text-[15px]', s.dead ? 'text-down' : 'text-ink')}>{s.dead ? `cash out, month ${s.dead}` : lakh(s.endCash)}</span>
            <span className="col-span-2 text-[12.5px] text-ink-3">
              Break-even {monthLabel(s.breakEven)} · lowest cash {lakh(s.minCash)} · year-1 revenue {lakh(s.rev12)}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function Evidence({ venture, results }) {
  const next = riskiest(venture, results.sens)
  return (
    <Card className="flex flex-col">
      <CardHead title="Evidence Score" meta="How much of the outcome rests on tested facts" />
      <EvidenceMeter value={results.evidence} />
      <p className="mt-5 text-[12px] uppercase tracking-[.08em] text-ink-3">Test these next</p>
      <ul className="mt-2 flex-1 space-y-2">
        {next.map((r) => (
          <li key={r.key} className="flex items-center gap-3 rounded-[14px] bg-wash px-3 py-2.5 text-[13px]">
            <FlaskConical size={15} className="shrink-0 text-ink-3" />
            <span className="min-w-0 flex-1"><span className="block truncate">{EXPERIMENTS[r.key].title}</span><span className="text-[12px] text-ink-3">{r.label} · drives {pct(r.share)}</span></span>
          </li>
        ))}
        {!next.length && <li className="text-[13px] text-ink-3">Every assumption that matters has been tested.</li>}
      </ul>
      <Link to="/app/validate" className="mt-4"><Button variant="white" className="w-full">Plan experiments</Button></Link>
    </Card>
  )
}

export default function Dashboard() {
  const { venture, results, stale } = useVenture()
  const nav = useNavigate()
  if (!venture || !results) return null
  const mc = results.mc
  return (
    <div className={cx('grid gap-4 transition-opacity', stale && 'opacity-70')}>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,.9fr)]">
        <Hero venture={venture} results={results} />
        <Scenarios results={results} />
        <Evidence venture={venture} results={results} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          [Gauge, 'Break-even', mc.medianBreakEven ? `Month ${mc.medianBreakEven}` : '36+ months', `${pct(mc.breakEven18)} reach it by month 18`],
          [Lightbulb, 'Runs out in year one', pct(mc.dead12), mc.medianDeath ? `when it happens: around month ${mc.medianDeath}` : 'in none of the futures'],
          [Factory, 'Capacity bottleneck', pct(mc.bottleneck.share), mc.bottleneck.firstMonth ? `of futures, first around month ${mc.bottleneck.firstMonth}` : 'demand stays within capacity'],
          [Users, 'Revenue, month 12', lakh(mc.months[11].rev50), `median · ${lakh(mc.months[35].rev50)} by month 36`],
        ].map(([Icon, l, v, h]) => (
          <Card key={l} className="flex flex-col gap-3">
            <div className="flex items-center justify-between"><span className="text-[13px] text-ink-2">{l}</span><Circle size={32}><Icon size={15} strokeWidth={1.7} /></Circle></div>
            <span className="num text-[30px] leading-none tracking-[-.04em]">{v}</span>
            <span className="text-[12.5px] text-ink-3">{h}</span>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <CardHead title="What kills you" meta="Which assumption moves cash at month 24 the most">
            <Link to="/app/risks" className="text-ink-3 hover:text-ink" aria-label="Open risks"><ArrowUpRight size={16} /></Link>
          </CardHead>
          <Tornado sens={results.sens} limit={6} onPick={() => nav('/app/assumptions')} />
        </Card>
        <Card className="flex flex-col">
          <CardHead title="The idea" meta={venture.kind} />
          <p className="text-[15px] leading-relaxed">{venture.oneLiner}</p>
          {venture.competitors?.length > 0 && (
            <>
              <p className="mt-5 text-[12px] uppercase tracking-[.08em] text-ink-3">Competitors</p>
              <ul className="mt-2 divide-y divide-rule text-[13px]">
                {venture.competitors.slice(0, 4).map((c) => (
                  <li key={c.name} className="flex gap-3 py-2"><span className="w-40 shrink-0 font-medium">{c.name}</span><span className="text-ink-2">{c.note}</span>
                    {c.url && <a href={c.url} target="_blank" rel="noreferrer" className="ml-auto text-ink-3 hover:text-ink"><ArrowUpRight size={14} /></a>}</li>
                ))}
              </ul>
            </>
          )}
          <div className="mt-auto flex gap-2 pt-5">
            <Link to="/app/assumptions"><Button variant="white">Edit assumptions</Button></Link>
            <Link to="/app/new"><Button variant="ghost">Test another idea</Button></Link>
          </div>
        </Card>
      </div>
    </div>
  )
}
