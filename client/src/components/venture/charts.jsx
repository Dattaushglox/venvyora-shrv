// Charts for the venture screens. Monochrome: ink for the line that matters, greys for ranges,
// colour only where it means something (green = survives, red = runs out).
import { Area, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { lakh, pct } from '@/lib/venture.jsx'
import { PRICE_STEPS, SPEND_STEPS } from '@/lib/sim/engine.js'
import { cx } from '@/components/ui/index.jsx'

const tip = {
  contentStyle: { borderRadius: 12, border: 'none', boxShadow: '0 0 0 1px var(--color-rule), 0 8px 24px -8px rgb(0 0 0 / .15)', fontSize: 12 },
  labelFormatter: (m) => `Month ${m}`,
}
const axis = { tick: { fontSize: 11, fill: 'var(--color-ink-3)' }, axisLine: false, tickLine: false }

/** Cash over 36 months: P10–P90 band, median line, zero line. `dark` for ink cards. */
export function FanChart({ months, height = 240, dark }) {
  const data = months.map((x) => ({ m: x.m, band: [x.p10, x.p90], p50: x.p50, p10: x.p10, p90: x.p90 }))
  const ink = dark ? '#fff' : 'var(--color-ink)'
  return (
    <div style={{ height }}>
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <XAxis dataKey="m" {...axis} ticks={[1, 6, 12, 18, 24, 30, 36]} tick={{ ...axis.tick, fill: dark ? 'rgb(255 255 255 / .45)' : axis.tick.fill }} />
          <YAxis {...axis} width={58} tickFormatter={lakh} tick={{ ...axis.tick, fill: dark ? 'rgb(255 255 255 / .45)' : axis.tick.fill }} />
          <Tooltip {...tip} formatter={(v, n) => (n === 'band' ? [`${lakh(v[0])} to ${lakh(v[1])}`, '80% of runs'] : [lakh(v), 'Median'])} />
          <ReferenceLine y={0} stroke={dark ? 'rgb(255 255 255 / .35)' : 'var(--color-down)'} strokeDasharray="3 4" />
          <Area dataKey="band" stroke="none" fill={ink} fillOpacity={dark ? 0.14 : 0.09} isAnimationActive={false} />
          <Line dataKey="p50" stroke={ink} strokeWidth={1.8} dot={false} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Share of simulated companies still alive each month. */
export function SurvivalChart({ months, height = 180 }) {
  const data = [{ m: 0, alive: 1 }, ...months.map((x) => ({ m: x.m, alive: x.alive }))]
  return (
    <div style={{ height }}>
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <XAxis dataKey="m" {...axis} ticks={[0, 6, 12, 18, 24, 30, 36]} />
          <YAxis {...axis} width={40} domain={[0, 1]} tickFormatter={(v) => pct(v)} />
          <Tooltip {...tip} formatter={(v) => [pct(v), 'Still has cash']} />
          <Area type="stepAfter" dataKey="alive" stroke="var(--color-ink)" strokeWidth={1.6} fill="var(--color-ink)" fillOpacity={0.06} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Cash lines for worst / realistic / best. */
export function ScenarioChart({ scenarios, height = 220 }) {
  const data = scenarios[0].series.map((_, i) => Object.fromEntries([['m', i + 1], ...scenarios.map((s) => [s.id, s.series[i].cash])]))
  const style = { bad: { stroke: 'var(--color-down)', strokeDasharray: '4 4' }, likely: { stroke: 'var(--color-ink)' }, good: { stroke: 'var(--color-up)', strokeDasharray: '4 4' } }
  return (
    <div style={{ height }}>
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <XAxis dataKey="m" {...axis} ticks={[1, 6, 12, 18, 24, 30, 36]} />
          <YAxis {...axis} width={58} tickFormatter={lakh} />
          <Tooltip {...tip} formatter={(v, n) => [lakh(v), scenarios.find((s) => s.id === n)?.label]} />
          <ReferenceLine y={0} stroke="var(--color-rule-2)" />
          {scenarios.map((s) => <Line key={s.id} dataKey={s.id} strokeWidth={s.id === 'likely' ? 1.8 : 1.3} dot={false} isAnimationActive={false} {...style[s.id]} />)}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Tornado: how far cash at month 24 moves when one assumption goes to its bad or good end. */
export function Tornado({ sens, limit = 7, onPick }) {
  const rows = sens.rows.slice(0, limit)
  const max = Math.max(1, ...rows.flatMap((r) => [Math.abs(r.bad - sens.baseCash), Math.abs(r.good - sens.baseCash)]))
  return (
    <div>
      <ul className="space-y-2.5">
        {rows.map((r, i) => {
          const lo = Math.min(r.bad, r.good) - sens.baseCash, hi = Math.max(r.bad, r.good) - sens.baseCash
          return (
            <li key={r.key}>
              <button onClick={() => onPick?.(r.key)} className="grid w-full grid-cols-[150px_1fr_44px] items-center gap-3 text-left text-[13px]">
                <span className={cx('truncate', i < 3 ? 'text-ink' : 'text-ink-2')}>{r.label}</span>
                <span className="relative h-5">
                  <span className="absolute inset-y-0 left-1/2 w-px bg-rule-2" />
                  <span className="absolute inset-y-[3px] rounded-[3px] bg-down/80" style={{ left: `${50 + (lo / max) * 50}%`, width: `${(-Math.min(0, lo) / max) * 50}%` }} />
                  <span className="absolute inset-y-[3px] rounded-[3px] bg-up/80" style={{ left: '50%', width: `${(Math.max(0, hi) / max) * 50}%` }} />
                </span>
                <span className="num text-right text-ink-3">{pct(r.share)}</span>
              </button>
            </li>
          )
        })}
      </ul>
      <div className="mt-3 flex justify-between pl-[162px] pr-[56px] text-[11px] text-ink-3">
        <span>bad end costs you</span><span>good end earns you</span>
      </div>
    </div>
  )
}

/** Decision map: survival probability for each price × marketing combination. */
export function DecisionMap({ map, current, onPick }) {
  const tone = (s) => (s >= 0.8 ? 'bg-up text-white' : s >= 0.6 ? 'bg-up/45 text-ink' : s >= 0.4 ? 'bg-warn/30 text-ink' : 'bg-down/25 text-ink')
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-1 text-[12px]">
        <thead>
          <tr>
            <th className="w-24 text-left font-normal text-ink-3">Marketing ↓ · Price →</th>
            {PRICE_STEPS.map((p) => <th key={p} className="num font-normal text-ink-3">{p === 1 ? 'now' : `${p > 1 ? '+' : '−'}${Math.round(Math.abs(p - 1) * 100)}%`}</th>)}
          </tr>
        </thead>
        <tbody>
          {SPEND_STEPS.map((s) => (
            <tr key={s}>
              <td className="num text-ink-3">{lakh(map.baseSpend * s)}/mo</td>
              {PRICE_STEPS.map((p) => {
                const c = map.cells.find((x) => x.price === p && x.spend === s)
                const isBest = map.best === c
                const isNow = current && Math.abs(current.priceMult - p) < 1e-6 && Math.abs(current.marketing - map.baseSpend * s) < 1
                return (
                  <td key={p}>
                    <button
                      onClick={() => onPick?.(c)}
                      title={`Survival ${pct(c.survival)} · break-even by month 18 ${pct(c.breakEven18)}`}
                      className={cx('num grid h-10 w-full place-items-center rounded-[10px] transition hover:scale-[1.04]', tone(c.survival), isBest && 'ring-2 ring-ink ring-offset-1', isNow && 'outline-2 outline-dashed outline-ink-2 outline-offset-1')}
                    >
                      {pct(c.survival)}
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[11.5px] text-ink-3">Each cell: share of 250 simulated futures that never run out of cash. Black ring = best found. Dashed = your current plan. Click a cell to try it.</p>
    </div>
  )
}

/** The Evidence Score as a big number with a bar. */
export function EvidenceMeter({ value, dark }) {
  return (
    <div>
      <div className="flex items-baseline gap-2">
        <span className="num text-[40px] leading-none tracking-[-.05em]">{value}%</span>
        <span className={cx('text-[13px]', dark ? 'text-white/55' : 'text-ink-3')}>evidence · {100 - value}% guesswork</span>
      </div>
      <div className={cx('mt-3 h-[5px] rounded-full', dark ? 'bg-white/15' : 'bg-rule')}>
        <div className={cx('h-full rounded-full transition-[width] duration-700', dark ? 'bg-white' : 'bg-ink')} style={{ width: `${value}%` }} />
      </div>
    </div>
  )
}
