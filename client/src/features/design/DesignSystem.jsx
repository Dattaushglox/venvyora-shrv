import { useState } from 'react'
import { Bell, Search, Sparkles, Wallet } from 'lucide-react'
import { Card, InkCard, Button, IconButton, Badge, Input, Progress, Stat, PageHeader, Segmented, Empty } from '@/components/ui/index.jsx'

// Live reference sheet — open /#/design tomorrow so everyone builds with the same parts.
const swatches = [
  ['canvas', '#e7e7ea'], ['frame', '#f3f3f5'], ['sheet', '#ffffff'], ['rule', '#e7e7eb'],
  ['ink', '#0e0e10'], ['ink-2', '#4b4b53'], ['ink-3', '#8b8b94'], ['night', '#0b0b0c'],
  ['up', '#2f7a52'], ['warn', '#a06a1e'], ['down', '#b3443a'], ['ivory', '#f2f0eb'],
]

export default function DesignSystem() {
  const [seg, setSeg] = useState('Week')
  return (
    <>
      <PageHeader subtitle="Tokens live in src/styles/index.css · components in src/components/ui · landing styles in pages/landing/landing.css" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="mb-3 text-sm text-ink-3">Colour tokens</div>
          <div className="grid grid-cols-4 gap-3">
            {swatches.map(([n, c]) => (
              <div key={n}>
                <div className="h-14 rounded-2xl border border-line" style={{ background: c }} />
                <div className="mt-1 text-xs">{n}</div>
                <div className="font-mono text-[11px] text-ink-3">{c}</div>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <div className="mb-3 text-sm text-ink-3">Type — Geist · Instrument Serif · Geist Mono</div>
          <div className="text-5xl tracking-[-.045em]">Display <em className="font-serif text-ink-2">serif</em></div>
          <div className="mt-2 text-2xl font-light">Heading 24 / light</div>
          <div className="mt-2 text-lg">Title 18 / regular</div>
          <div className="mt-2">Body 16 / regular — the quick brown fox.</div>
          <div className="mt-2 text-sm text-ink-3">Caption 14 / muted</div>
          <div className="mt-2 font-mono text-sm">mono · ₹ 8,42,300.00</div>
        </Card>
        <Card className="space-y-4">
          <div className="text-sm text-ink-3">Buttons & controls</div>
          <div className="flex flex-wrap gap-2">
            <Button>Primary</Button><Button variant="glass">Glass</Button><Button variant="outline">Outline</Button><Button variant="ghost">Ghost</Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <IconButton active><Bell size={18} /></IconButton><IconButton><Search size={18} /></IconButton>
            <Badge>2</Badge><Badge tone="soft">soft</Badge><Badge tone="up">+12%</Badge><Badge tone="down">flagged</Badge>
          </div>
          <Segmented options={['Day', 'Week', 'Month', 'Year']} value={seg} onChange={setSeg} />
          <Input icon={Search} placeholder="Input with icon" />
          <Progress value={64} />
        </Card>
        <div className="grid gap-4">
          <Stat label="Stat tile" value="₹8,42,300" delta={12.4} icon={Wallet} />
          <InkCard>
            <div className="flex items-center gap-2 text-sm text-white/70"><Sparkles size={16} /> Ink card</div>
            <div className="mt-3 text-xl font-light">Use for the one hero / AI element per screen.</div>
            <div className="mt-4"><Progress value={40} dark /></div>
          </InkCard>
          <Empty title="Empty state" hint="When a list has nothing yet" />
        </div>
      </div>
    </>
  )
}
