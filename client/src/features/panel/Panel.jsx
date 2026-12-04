import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, MessageCircleQuestion, Eye } from 'lucide-react'
import { Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, CardHead, Badge, Button, cx } from '@/components/ui/index.jsx'
import { useVenture, pct } from '@/lib/venture.jsx'
import { vanWestendorp } from '@/lib/sim/next.js'
import { panelFor, QUESTIONS } from './personas.js'
import AiPanel from './AiPanel.jsx'
import './panel.css'

const rupee = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`
const initials = (n) => n.replace(/^(Dr\.|Mr\.|Ms\.)\s*/, '').split(/[ ,]/)[0].slice(0, 2).toUpperCase()

export default function Panel() {
  const { venture, update } = useVenture()
  const [asked, setAsked] = useState(false)
  const [reveal, setReveal] = useState(false)
  const panel = useMemo(() => (venture ? panelFor(venture) : []), [venture?.template, venture?.assumptions]) // eslint-disable-line react-hooks/exhaustive-deps
  const vw = useMemo(() => (panel.length ? vanWestendorp(panel.map((p) => p.answers)) : null), [panel])
  if (!venture || !vw) return null

  const priceA = venture.assumptions.find((a) => a.key === 'price')
  const yourPrice = priceA.likely * (venture.levers.priceMult ?? 1)
  const tryShare = panel.reduce((s, p) => s + p.wouldTry, 0) / panel.length
  const inside = yourPrice >= vw.pmc && yourPrice <= vw.pme
  const data = vw.grid.map((p, i) => ({ p, tooCheap: vw.curves.tooCheap[i], notCheap: vw.curves.notCheap[i], notExpensive: vw.curves.notExpensive[i], tooExpensive: vw.curves.tooExpensive[i] }))
  const applied = priceA.note?.startsWith('Customer panel')

  const apply = () => update((v) => ({
    assumptions: v.assumptions.map((a) => (a.key === 'price'
      ? { ...a, low: Math.round(vw.pmc), likely: Math.round(Math.min(Math.max(a.likely, vw.pmc), vw.pme)), high: Math.round(vw.pme), source: 'ai', note: `Customer panel (synthetic): acceptable ${rupee(vw.pmc)}–${rupee(vw.pme)}, optimal ${rupee(vw.opp)}.` }
      : a)),
  }))

  return (
    <div className="grid gap-4">
      <div className="card-ink silk grid gap-6 p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div>
          <Badge tone="warn">sample panel · synthetic answers</Badge>
          <h2 className="mt-4 text-[30px] leading-tight tracking-[-.035em]">Ask ten customers what it should cost, before they see your price.</h2>
          <p className="mt-3 max-w-[56ch] text-[14px] text-white/65">Each persona answers the four Van Westendorp questions. Hiding your price stops the answers from anchoring on it. The curves give the range people accept and the price they push back on least.</p>
          {!asked && <Button variant="invert" className="mt-5" onClick={() => setAsked(true)}><MessageCircleQuestion size={15} /> Ask the panel</Button>}
        </div>
        <ol className="space-y-2 self-center">
          {QUESTIONS.map(([k, q], i) => (
            <li key={k} className="flex gap-3 rounded-[14px] bg-white/[.06] p-3 text-[13.5px]">
              <span className="num grid size-6 shrink-0 place-items-center rounded-full bg-white text-[11px] text-ink">{i + 1}</span>{q}
            </li>
          ))}
        </ol>
      </div>

      <AiPanel />

      {asked && (
        <>
          <Card className="overflow-x-auto p-0">
            <table className="w-full min-w-[820px] text-[13px]">
              <thead>
                <tr className="border-b border-rule text-left text-[11.5px] uppercase tracking-[.06em] text-ink-3">
                  <th className="py-3 pl-5 font-normal">Persona</th>
                  <th className="font-normal">Too cheap</th><th className="font-normal">Bargain</th><th className="font-normal">Expensive</th><th className="font-normal">Too expensive</th>
                  <th className="pr-5 text-right font-normal">Would try</th>
                </tr>
              </thead>
              <tbody>
                {panel.map((p, i) => (
                  <tr key={p.name} className="vy-rise border-b border-rule last:border-0" style={{ animationDelay: `${i * 70}ms` }}>
                    <td className="py-2.5 pl-5 pr-4">
                      <div className="flex items-center gap-3">
                        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-wash text-[11px] font-medium">{initials(p.name)}</span>
                        <span><span className="block font-medium">{p.name}</span><span className="text-[12px] text-ink-3">{p.who}</span></span>
                      </div>
                    </td>
                    {['tooCheap', 'cheap', 'expensive', 'tooExpensive'].map((k) => <td key={k} className="num">{rupee(p.answers[k])}</td>)}
                    <td className="num pr-5 text-right">{pct(p.wouldTry)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <Card>
              <CardHead title="Price sensitivity" meta="Share of the panel at each price. Green band: the range people accept.">
                {!reveal && <Button size="sm" variant="white" onClick={() => setReveal(true)}><Eye size={13} /> Show my price</Button>}
              </CardHead>
              <div style={{ height: 300 }}>
                <ResponsiveContainer>
                  <LineChart data={data} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}>
                    <XAxis dataKey="p" type="number" domain={['dataMin', 'dataMax']} tickFormatter={rupee} tick={{ fontSize: 11, fill: 'var(--color-ink-3)' }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 1]} tickFormatter={(v) => pct(v)} width={40} tick={{ fontSize: 11, fill: 'var(--color-ink-3)' }} axisLine={false} tickLine={false} />
                    <Tooltip labelFormatter={rupee} formatter={(v, n) => [pct(v), { tooCheap: 'Too cheap', notCheap: 'Not a bargain', notExpensive: 'Not expensive', tooExpensive: 'Too expensive' }[n]]} contentStyle={{ borderRadius: 12, border: 'none', fontSize: 12, boxShadow: '0 0 0 1px var(--color-rule)' }} />
                    {vw.pmc && vw.pme && <ReferenceArea x1={vw.pmc} x2={vw.pme} fill="var(--color-up)" fillOpacity={0.08} />}
                    {vw.opp && <ReferenceLine x={vw.opp} stroke="var(--color-up)" strokeDasharray="3 3" label={{ value: 'optimal', position: 'insideTopRight', fontSize: 11, fill: 'var(--color-up)' }} />}
                    {reveal && <ReferenceLine x={yourPrice} stroke="var(--color-ink)" strokeWidth={1.5} label={{ value: 'you', position: 'insideTopLeft', fontSize: 11, fill: 'var(--color-ink)' }} />}
                    <Line dataKey="tooCheap" stroke="var(--color-ink-3)" strokeDasharray="4 4" dot={false} isAnimationActive={false} />
                    <Line dataKey="notCheap" stroke="var(--color-ink-3)" dot={false} isAnimationActive={false} />
                    <Line dataKey="notExpensive" stroke="var(--color-ink)" dot={false} isAnimationActive={false} />
                    <Line dataKey="tooExpensive" stroke="var(--color-ink)" strokeDasharray="4 4" dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-2 text-[11.5px] text-ink-3">Dashed: too cheap (grey) and too expensive (black). Solid: not a bargain (grey) and not expensive (black). Where they cross sets the range.</p>
            </Card>

            <Card className="flex flex-col">
              <CardHead title="What the panel says" />
              <dl className="grid grid-cols-2 gap-3">
                {[['Acceptable from', vw.pmc], ['Acceptable up to', vw.pme], ['Optimal price', vw.opp], ['Indifference price', vw.ipp]].map(([l, v]) => (
                  <div key={l} className="rounded-[14px] bg-wash p-3"><dt className="text-[12px] text-ink-3">{l}</dt><dd className="num mt-1 text-[20px] tracking-[-.03em]">{v ? rupee(v) : '—'}</dd></div>
                ))}
              </dl>
              <div className="mt-4 rounded-[14px] p-3.5 text-[13.5px] shadow-[inset_0_0_0_1px_var(--color-rule)]">
                <span className="num font-medium">{pct(tryShare)}</span> of the panel would ever try it. In the engine this is the share of your segment that can ever become a customer.
              </div>
              {reveal && (
                <p className={cx('mt-3 text-[13.5px]', inside ? 'text-up' : 'text-down')}>
                  Your price, {rupee(yourPrice)}, is {inside ? 'inside' : yourPrice < vw.pmc ? 'below' : 'above'} the acceptable range{inside ? '.' : ' — expect people to doubt it or walk away.'}
                </p>
              )}
              <div className="mt-auto flex flex-wrap gap-2 pt-5">
                {applied ? <Badge tone="up"><Check size={12} /> Applied to the price assumption</Badge> : <Button onClick={apply}>Use {rupee(vw.pmc)}–{rupee(vw.pme)} as the price range</Button>}
                <Link to="/app/simulate"><Button variant="ghost">Simulate</Button></Link>
              </div>
              <p className="mt-3 text-[11.5px] text-ink-3">Synthetic answers count as an AI guess in the Evidence Score. A real pre-order test is still the proof.</p>
            </Card>
          </div>
          <p className="text-center text-[12px] text-ink-3">Sample persona library ({panel.length} people) — replace it with your sourced audience pack.</p>
        </>
      )}
    </div>
  )
}
