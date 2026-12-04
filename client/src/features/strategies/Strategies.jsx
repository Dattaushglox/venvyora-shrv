import { useMemo, useState } from 'react'
import { Check, Info } from 'lucide-react'
import { CartesianGrid, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis, LabelList } from 'recharts'
import { Card, CardHead, Badge, Button, PageHeader, Segmented, cx } from '@/components/ui/index.jsx'
import { useVenture, lakh, pct } from '@/lib/venture.jsx'
import { MARKETS, compareStrategies } from '@/lib/sim/next.js'

export default function Strategies() {
  const { venture, update } = useVenture()
  const [market, setMarket] = useState('Base')
  const marketId = MARKETS.find((m) => m.label === market).id
  const cmp = useMemo(() => (venture ? compareStrategies(venture, { market: marketId }) : null),
    [venture?.assumptions, venture?.levers, venture?.shocks, marketId]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!venture || !cmp) return null

  const rec = cmp.rows.find((r) => r.id === cmp.recommended)
  const isCurrent = (r) => Math.abs(r.levers.priceMult - (venture.levers.priceMult ?? 1)) < 1e-6 && Math.abs(r.levers.marketing - venture.levers.marketing) < 1
  const use = (r) => update((v) => ({ levers: { ...v.levers, priceMult: r.levers.priceMult, marketing: Math.round(r.levers.marketing) } }))

  return (
    <div>
      <PageHeader
        subtitle="Six ways to run the same business, each tested on the same 1,000 simulated futures — so the differences come from the plan, not from luck."
        actions={<Segmented options={MARKETS.map((m) => m.label)} value={market} onChange={setMarket} />}
      />

      <div className="card-ink silk mb-4 grid gap-5 p-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div>
          <p className="text-[13px] text-white/60">Recommended in a {market.toLowerCase()} market · {MARKETS.find((m) => m.id === marketId).detail.toLowerCase()}</p>
          <h2 className="mt-3 text-[34px] leading-tight tracking-[-.035em]">{rec.label}</h2>
          <p className="mt-2 max-w-[52ch] text-[14px] text-white/65">{rec.detail} It survives in {pct(rec.survival)} of futures and still earns {lakh(rec.rev24)} a month by month 24.</p>
          <div className="mt-5 flex gap-2">
            {isCurrent(rec) ? <Badge tone="up"><Check size={12} /> Your current plan</Badge> : <Button variant="invert" onClick={() => use(rec)}>Use this plan</Button>}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3 self-end">
          {[['Survives 3 years', pct(rec.survival)], ['Break-even', rec.medianBreakEven ? `M${rec.medianBreakEven}` : '36+'], ['Revenue, M24', lakh(rec.rev24)]].map(([l, v]) => (
            <div key={l} className="rounded-[14px] bg-white/[.07] p-3.5"><p className="text-[11.5px] text-white/55">{l}</p><p className="num mt-1 text-[22px] tracking-[-.03em]">{v}</p></div>
          ))}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {cmp.rows.map((r) => (
          <Card key={r.id} className={cx('flex flex-col', r.id === cmp.recommended && 'shadow-[0_0_0_1.5px_var(--color-ink)]')}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[15px] font-medium">{r.label}</span>
              {r.id === cmp.recommended && <Badge tone="ink">Recommended</Badge>}
              {r.id === cmp.safest && r.id !== cmp.recommended && <Badge tone="soft">Safest</Badge>}
              {r.raise > 0 && <Badge tone="warn">needs investors</Badge>}
              {isCurrent(r) && <Badge tone="up">current</Badge>}
            </div>
            <p className="mt-1 text-[12.5px] text-ink-3">{r.detail}</p>
            <div className="mt-4 flex items-end gap-2">
              <span className={cx('num text-[38px] leading-none tracking-[-.05em]', r.survival < 0.45 && 'text-down')}>{pct(r.survival)}</span>
              <span className="pb-1 text-[12px] text-ink-3">survive 3 years</span>
            </div>
            <div className="mt-3 h-[5px] rounded-full bg-rule"><div className={cx('h-full rounded-full', r.survival >= 0.7 ? 'bg-up' : r.survival >= 0.45 ? 'bg-warn' : 'bg-down')} style={{ width: pct(r.survival) }} /></div>
            <dl className="mt-4 grid grid-cols-3 gap-2 text-[12px]">
              <div><dt className="text-ink-3">Break-even</dt><dd className="num mt-0.5 text-[13.5px]">{r.medianBreakEven ? `month ${r.medianBreakEven}` : '36+'}</dd></div>
              <div><dt className="text-ink-3">Revenue M24</dt><dd className={cx('num mt-0.5 text-[13.5px]', r.rev24 < cmp.floor && 'text-ink-3')}>{lakh(r.rev24)}</dd></div>
              <div><dt className="text-ink-3">Cash M36</dt><dd className={cx('num mt-0.5 text-[13.5px]', r.cash36 < 0 && 'text-down')}>{lakh(r.cash36)}</dd></div>
            </dl>
            <div className="mt-auto pt-4">
              {!isCurrent(r) && <Button size="sm" variant="white" onClick={() => use(r)}>Try this plan</Button>}
            </div>
          </Card>
        ))}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card>
          <CardHead title="Survival against growth" meta="Up = safer. Right = bigger. The best plans sit top-right." />
          <div style={{ height: 280 }}>
            <ResponsiveContainer>
              <ScatterChart margin={{ top: 16, right: 24, bottom: 8, left: 0 }}>
                <CartesianGrid stroke="var(--color-rule)" />
                <XAxis type="number" dataKey="rev24" name="Revenue M24" tickFormatter={lakh} tick={{ fontSize: 11, fill: 'var(--color-ink-3)' }} axisLine={false} tickLine={false} domain={['auto', 'auto']} />
                <YAxis type="number" dataKey="survival" name="Survival" tickFormatter={(v) => pct(v)} domain={[0, 1]} width={42} tick={{ fontSize: 11, fill: 'var(--color-ink-3)' }} axisLine={false} tickLine={false} />
                <ZAxis range={[90, 90]} />
                <Tooltip cursor={false} formatter={(v, n) => (n === 'Survival' ? pct(v) : lakh(v))} contentStyle={{ borderRadius: 12, border: 'none', fontSize: 12, boxShadow: '0 0 0 1px var(--color-rule)' }} />
                <Scatter data={cmp.rows} fill="var(--color-ink)">
                  <LabelList dataKey="label" content={({ x, y, value }) => <text x={x} y={y - 10} textAnchor="middle" fontSize={11} fill="var(--color-ink-2)">{value}</text>} />
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <CardHead title="How the pick is made" />
          <ul className="space-y-3 text-[13px] leading-relaxed text-ink-2">
            <li className="flex gap-2.5"><Info size={15} className="mt-0.5 shrink-0 text-ink-3" /><span>Every plan runs on the <b className="font-medium text-ink">same 1,000 futures</b> (common random numbers), so a 5-point gap is the plan, not noise.</span></li>
            <li className="flex gap-2.5"><Info size={15} className="mt-0.5 shrink-0 text-ink-3" /><span>Survival alone would always pick “spend nothing”. So the pick is the safest plan that still reaches at least <b className="num font-medium text-ink">{lakh(cmp.floor)}</b> monthly revenue by month 24 (60% of the best).</span></li>
            <li className="flex gap-2.5"><Info size={15} className="mt-0.5 shrink-0 text-ink-3" /><span>“Raise at month 6” depends on investors, so it is shown but never recommended. It assumes a 40% chance the round closes.</span></li>
            <li className="flex gap-2.5"><Info size={15} className="mt-0.5 shrink-0 text-ink-3" /><span>Downturn and Boom scale market size, customer cost, churn and purchase rate together. Stress-lab shocks you switched on still apply.</span></li>
          </ul>
        </Card>
      </div>
    </div>
  )
}
