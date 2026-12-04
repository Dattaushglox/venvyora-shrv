import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, ChevronLeft, ChevronRight, Plus, LayoutGrid, FolderOpen, FileText, FileSpreadsheet, Upload, Wallet, CreditCard, Activity, ArrowUpRight } from 'lucide-react'
import { LineChart, Line, ResponsiveContainer, Tooltip, XAxis } from 'recharts'
import { Card, CardHead, Circle, Segmented, Avatars, Progress, Badge, cx } from '@/components/ui/index.jsx'
import { inr } from '@/lib/mock.js'
import { useTx } from '@/lib/store.jsx'
import { summarize, inr as inr2 } from '@/lib/insights.js'

/* ───────────────── 1 · scheduled payments timeline (reference: the gantt) ───────────────── */
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const LANES = [
  { lane: 'Payroll', items: [{ from: 0.15, to: 2.5, label: '₹4.2L payroll', who: ['Asha R', 'Vik M', 'Neha P'] }] },
  { lane: 'Vendors', items: [{ from: 1.2, to: 3.2, label: 'AWS · Figma', who: ['AWS'] }] },
  { lane: 'Subscriptions', items: [{ from: 2.1, to: 4.0, label: '7 renewals', who: ['GW', 'NT'] }, { from: 4.35, to: 5.7, label: 'Slack', who: ['SL'] }] },
  { lane: 'Taxes', items: [{ from: 3.55, to: 5.25, label: 'GST ₹62.4k', who: ['GST'] }], add: true },
  { lane: 'Loans', items: [{ from: 5.1, to: 5.5, label: '', who: ['HD'], dot: true }] },
]
const TODAY = 3.45 // Thursday afternoon

function PaymentsTimeline() {
  const [range, setRange] = useState('Week')
  return (
    <section className="flex flex-col">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <span className="flex items-center gap-2 text-[13px] text-ink-2"><CalendarDays size={16} /> 30 Nov – 6 Dec 2026</span>
        <span className="flex">
          <button className="grid size-7 place-items-center rounded-full text-ink-3 hover:bg-black/5 hover:text-ink" aria-label="Previous week"><ChevronLeft size={15} /></button>
          <button className="grid size-7 place-items-center rounded-full text-ink-3 hover:bg-black/5 hover:text-ink" aria-label="Next week"><ChevronRight size={15} /></button>
        </span>
        <Segmented className="ml-auto" options={['Day', 'Week', 'Month', 'Year']} value={range} onChange={setRange} />
      </div>
      <div className="h-px bg-rule-2" />

      <div className="relative mt-4 grid grid-cols-[104px_1fr] gap-y-2">
        {LANES.map(({ lane, items, add }) => (
          <div key={lane} className="contents">
            <div className="flex h-11 items-center text-[13px] text-ink-2">{lane}</div>
            <div className="relative h-11">
              {items.map((it, i) => {
                const left = (it.from / 7) * 100, width = ((it.to - it.from) / 7) * 100
                if (it.dot) return (
                  <span key={i} className="absolute top-1/2 -translate-y-1/2" style={{ left: `${left}%` }} title="EMI · HDFC · ₹24,800">
                    <Avatars names={it.who} size={28} />
                  </span>
                )
                return (
                  <div
                    key={i}
                    className="group absolute top-1/2 flex h-9 -translate-y-1/2 items-center justify-between gap-2 rounded-full bg-ink pl-4 pr-1 text-white transition-transform duration-300 hover:-translate-y-[calc(50%+2px)]"
                    style={{ left: `${left}%`, width: `${width}%` }}
                  >
                    <span className="truncate text-[12px]">{it.label}</span>
                    <Avatars names={it.who} size={26} dark />
                  </div>
                )
              })}
              {add && (
                <button className="absolute top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-sheet text-ink-2 shadow-[0_0_0_1px_var(--color-rule)] hover:text-ink" style={{ left: 'calc(75% + 8px)' }} aria-label="Schedule a payment">
                  <Plus size={15} />
                </button>
              )}
            </div>
          </div>
        ))}

        {/* today marker */}
        <div className="pointer-events-none absolute bottom-0 top-0" style={{ left: `calc(104px + (100% - 104px) * ${TODAY / 7})` }}>
          <div className="h-full w-px bg-ink/25" />
          <span className="absolute -top-1 left-1/2 -translate-x-1/2 -translate-y-full rounded-full bg-ink px-2 py-0.5 text-[10px] text-white">Today</span>
        </div>
        <span className="pointer-events-none absolute text-[11px] text-ink-3" style={{ left: 'calc(104px + (100% - 104px) * .73)', top: 84 }}>bank holiday</span>
      </div>

      <div className="mt-3 grid grid-cols-[104px_1fr]">
        <span />
        <div className="mono grid grid-cols-7 text-[11px] text-ink-3">
          {DAYS.map((d, i) => <span key={d} className={cx(i === 3 && 'text-ink')}>{d} {i === 0 ? 30 : i}</span>)}
        </div>
      </div>
    </section>
  )
}

/* ───────────────── 2 · cash flow (reference: ongoing projects) ───────────────── */
function CashFlow() {
  const data = [42, 51, 38, 47, 62, 55, 71, 64, 80, 74].map((v, i) => ({ month: i, income: v * 6000, spend: (v * 0.62 + (i % 3) * 6) * 6000 }))
  return (
    <Card className="flex flex-col">
      <CardHead title="Cash flow" meta="Net margin">
        <button className="text-ink-3 hover:text-ink" aria-label="More views"><LayoutGrid size={16} /></button>
      </CardHead>
      <div className="num text-[34px] leading-none tracking-[-.05em]">18.4%</div>
      <p className="mt-1.5 text-[12.5px] text-ink-3">vs 15.1% last month</p>
      <div className="-mx-2 my-3 min-h-[92px] flex-1">
        <ResponsiveContainer>
          <LineChart data={data}>
            <XAxis dataKey="month" hide />
            <Tooltip
              cursor={{ stroke: 'var(--color-rule-2)' }}
              contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 0 0 1px var(--color-rule), 0 8px 24px -8px rgb(0 0 0 / .15)', fontSize: 12 }}
              formatter={(v, n) => [inr(v), n === 'income' ? 'In' : 'Out']}
            />
            <Line type="natural" dataKey="income" stroke="var(--color-ink)" strokeWidth={1.6} dot={false} />
            <Line type="natural" dataKey="spend" stroke="var(--color-ink-3)" strokeWidth={1.2} strokeDasharray="3 4" dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-auto space-y-2.5 text-[13px]">
        {[['Revenue', '₹4,80,000', 'bg-ink'], ['Operating costs', '₹3,12,400', 'bg-ink-3'], ['Other', '₹79,300', 'bg-rule-2']].map(([l, v, c]) => (
          <li key={l} className="flex items-center gap-2.5">
            <i className={'size-1.5 rounded-full ' + c} /><span className="text-ink-2">{l}</span>
            <span className="num ml-auto">{v}</span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

/* ───────────────── 3 · AI analyst (reference: dark file preview) ───────────────── */
function Orb() {
  return (
    <div className="relative mx-auto my-2 aspect-square w-full max-w-[200px]" aria-hidden="true">
      <svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full animate-[spin_40s_linear_infinite] text-white">
        {Array.from({ length: 9 }).map((_, i) => (
          <ellipse key={i} cx="100" cy="100" rx="92" ry={20 + i * 9} fill="none" stroke="currentColor" strokeOpacity={0.08 + i * 0.015} transform={`rotate(${i * 20} 100 100)`} />
        ))}
      </svg>
      <div className="absolute inset-[26%] rounded-full" style={{ background: 'radial-gradient(circle at 35% 30%, #fff 0%, #d9d9de 28%, #77777f 62%, #1b1b1f 100%)', boxShadow: '0 20px 40px -10px rgb(0 0 0 / .7), inset -10px -14px 30px rgb(0 0 0 / .45)' }} />
      <div className="absolute inset-[26%] rounded-full" style={{ background: 'radial-gradient(circle at 70% 80%, rgb(255 255 255 / .25), transparent 40%)' }} />
    </div>
  )
}

function Analyst() {
  const { tx } = useTx()
  const s = summarize(tx)
  const top = s?.flagged[0]
  return (
    <div className="card-ink flex flex-col p-5">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-[14px]"><Activity size={16} /> AI analyst</span>
        <Badge tone="warn">{s ? `${s.flagged.length} to review` : 'sample'}</Badge>
      </div>
      <Orb />
      {top ? (
        <>
          <p className="text-[14px] leading-snug">{inr2(Math.abs(top.amount))} to {top.payee || top.merchant}. {top.reasons[0]}.</p>
          <p className="mono mt-1 text-[11px] text-white/45">{top.date}{top.time && ` ${top.time}`} · score {top.score?.toFixed?.(2) ?? '—'}</p>
        </>
      ) : (
        <>
          <p className="text-[14px] leading-snug">{s ? 'Nothing unusual in your statement.' : 'Import a statement and anything unusual shows up here, with the reason.'}</p>
          <p className="mono mt-1 text-[11px] text-white/45">rules + isolation forest</p>
        </>
      )}
      <div className="mt-4 flex items-center gap-2.5 border-t border-white/10 pt-4">
        <span className="grid size-8 place-items-center rounded-full bg-white text-[11px] font-semibold text-ink">AI</span>
        <span className="text-[12.5px] leading-tight">Venvyora<br /><span className="text-white/45">{s ? `${s.count} transactions checked` : 'no data yet'}</span></span>
        <Link to={s ? '/app/assistant' : '/app/import'} className="ml-auto grid size-9 place-items-center rounded-full bg-white text-ink transition hover:scale-105" aria-label="Ask the assistant"><ArrowUpRight size={16} /></Link>
      </div>
    </div>
  )
}

/* ───────────────── 4 · statements (reference: all files) ───────────────── */
const FILES = [
  { n: 'HDFC_Statement_Nov.csv', icon: FileSpreadsheet, s: '128 rows' },
  { n: 'Invoice_Stroke_LLC.pdf', icon: FileText, s: '₹1,25,000' },
  { n: 'GST_Return_Q3.pdf', icon: FileText, s: 'filed' },
  { n: 'Payroll_December.xlsx', icon: FileSpreadsheet, s: '12 people' },
]
function Statements() {
  return (
    <Card className="flex flex-col">
      <div className="mb-4 flex items-center gap-3">
        <Circle ink size={40}><FolderOpen size={16} /></Circle>
        <span className="text-[14px] font-medium">Statements</span>
        <span className="text-[13px] text-ink-3">4 files</span>
        <button className="ml-auto text-ink-3 hover:text-ink" aria-label="Upload"><Upload size={16} /></button>
      </div>
      <ul className="space-y-2">
        {FILES.map(({ n, icon: Icon, s }) => (
          <li key={n}>
            <button className="flex h-12 w-full items-center gap-3 rounded-full px-2 text-left shadow-[inset_0_0_0_1px_var(--color-rule-2)] transition hover:bg-wash">
              <span className="grid h-8 w-7 place-items-center rounded-md bg-ink text-white"><Icon size={13} /></span>
              <span className="min-w-0 flex-1 truncate text-[13px]">{n}</span>
              <span className="pr-3 text-[12px] text-ink-3">{s}</span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  )
}

/* ───────────────── 5 · accounts (reference: team panel) ───────────────── */
function RunwayBars() {
  // stacked white segments like the reference "Development" equaliser
  const cols = [3, 5, 4, 6, 4, 7, 9]
  return (
    <div className="flex h-[120px] items-end gap-1.5">
      {cols.map((n, i) => (
        <div key={i} className="flex w-5 flex-col-reverse gap-[3px]">
          {Array.from({ length: n }).map((_, j) => <i key={j} className={cx('block h-[9px] rounded-[2px]', i === cols.length - 1 ? 'bg-white' : 'bg-white/80')} />)}
        </div>
      ))}
    </div>
  )
}

function Accounts() {
  const accts = [
    { name: 'HDFC Savings', role: 'Operating account', used: 62, people: ['Hritik S', 'Asha R', 'Vik M'], n: 3 },
    { name: 'ICICI Current', role: 'Payroll account', used: 81, people: ['Neha P', 'Ravi K', 'Sara J'], n: 3 },
  ]
  return (
    <section className="flex flex-col">
      <div className="mb-3 flex flex-wrap items-center gap-x-8 gap-y-3 px-1">
        <span className="flex items-center gap-2.5">
          <span className="text-[26px] tracking-[-.04em]">Accounts</span>
          <Badge>+3</Badge>
        </span>
        {[
          [Wallet, 'Total balance', '₹8.42L', '+12.4%'],
          [CreditCard, 'Cards active', '3', '+1'],
        ].map(([Icon, l, v, d]) => (
          <span key={l} className="flex items-center gap-2.5">
            <Circle size={34}><Icon size={15} strokeWidth={1.7} /></Circle>
            <span className="leading-tight"><span className="block text-[11.5px] text-ink-3">{l}</span><span className="num text-[16px]">{v}</span></span>
            <span className="num text-[11.5px] text-up">{d}</span>
          </span>
        ))}
        <span className="flex items-center gap-2.5">
          <Circle size={34}><Activity size={15} strokeWidth={1.7} /></Circle>
          <span className="leading-tight"><span className="block text-[11.5px] text-ink-3">Runway</span><span className="num text-[16px]">14 mo</span></span>
          <svg width="70" height="22" viewBox="0 0 70 22" className="text-ink"><path d="M1 16 C 10 4, 16 20, 26 12 S 42 2, 50 10 S 62 14, 69 6" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>
        </span>
      </div>

      <div className="card-ink silk grid flex-1 grid-cols-1 gap-3 p-4 md:grid-cols-[1fr_1fr_auto]">
        {accts.map((a) => (
          <div key={a.name} className="flex flex-col rounded-[18px] p-4">
            <span className="text-[15px]">{a.name}</span>
            <span className="text-[12px] text-white/50">{a.role}</span>
            <span className="mt-4"><Avatars names={a.people} size={30} dark /></span>
            <div className="mt-auto pt-6"><Progress dark label="Monthly limit used" value={a.used} /></div>
            <div className="mt-3 flex items-center gap-4 text-[12px] text-white/55">
              <span className="num">{a.n} signatories</span><span className="num">· 2 pending</span>
            </div>
          </div>
        ))}
        <div className="flex flex-col justify-between rounded-[18px] p-4 md:w-[190px]">
          <span className="text-[15px]">Cash runway</span>
          <RunwayBars />
          <span className="mono text-[11px] text-white/50">Jun → Dec</span>
        </div>
      </div>
    </section>
  )
}

export default function Dashboard() {
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,.85fr)_minmax(0,.85fr)]">
        <PaymentsTimeline />
        <CashFlow />
        <Analyst />
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,.85fr)_minmax(0,2.85fr)]">
        <Statements />
        <Accounts />
      </div>
    </div>
  )
}
