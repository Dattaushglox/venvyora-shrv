// Small monochrome diagrams for the feature bento. SVG only, currentColor, no stock icons.
export function SheetViz() {
  // assumptions as ranges, each with its source
  const rows = [['Price', '₹199 – 269', 'You'], ['Cost to win a customer', '₹120 – 400', 'AI guess'], ['Customers lost monthly', '12 – 28%', 'AI guess'], ['Supplier cost', '₹95 – 130', 'Benchmark']]
  return (
    <div className="vy-viz vy-viz--sheet">
      {rows.map(([l, r, s]) => (
        <span key={l}><b>{l}</b><small className="num">{r}</small><em className={s === 'AI guess' ? 'is-guess' : ''}>{s}</em></span>
      ))}
    </div>
  )
}

export function FanViz() {
  return (
    <svg className="vy-viz" viewBox="0 0 260 120" aria-hidden="true">
      <line x1="16" y1="84" x2="244" y2="84" stroke="currentColor" strokeOpacity=".25" strokeDasharray="3 4" />
      <path d="M16 80 C 60 92, 120 70, 244 18 L 244 104 C 150 100, 70 96, 16 80 Z" fill="currentColor" opacity=".09" />
      <path d="M16 80 C 60 86, 120 74, 244 58" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <text x="20" y="20" fontSize="10" fill="currentColor" opacity=".6" fontFamily="var(--font-mono)">2,000 futures · 36 months</text>
      <text x="196" y="96" fontSize="9" fill="currentColor" opacity=".5" fontFamily="var(--font-mono)">₹0</text>
    </svg>
  )
}

export function TornadoViz() {
  const rows = [['Price', 70, 92], ['CAC', 84, 34], ['Unit cost', 54, 46], ['Repeat', 64, 32], ['Churn', 50, 14]]
  return (
    <svg className="vy-viz" viewBox="0 0 260 120" aria-hidden="true">
      <line x1="150" y1="8" x2="150" y2="112" stroke="currentColor" strokeOpacity=".2" />
      {rows.map(([l, bad, good], i) => (
        <g key={l}>
          <text x="16" y={22 + i * 21} fontSize="10" fill="currentColor" opacity={i < 2 ? 0.9 : 0.55} fontFamily="var(--font-mono)">{l}</text>
          <rect x={150 - bad} y={13 + i * 21} width={bad} height="12" rx="2" fill="currentColor" opacity=".28" />
          <rect x="150" y={13 + i * 21} width={good * 0.95} height="12" rx="2" fill="currentColor" opacity={i < 2 ? 0.95 : 0.6} />
        </g>
      ))}
    </svg>
  )
}

export function EvidenceViz() {
  // the plan moves from guesswork to evidence as experiments come in
  const steps = [['Today', 22], ['After 1 test', 41], ['After 3 tests', 61]]
  return (
    <div className="vy-viz vy-viz--evidence">
      {steps.map(([l, v], i) => (
        <span key={l} className={i === steps.length - 1 ? 'on' : ''}>
          <strong className="num">{v}%</strong><small>{l}</small><i style={{ '--w': v + '%' }} />
        </span>
      ))}
    </div>
  )
}

export function StressViz() {
  const s = [['Competitor cuts prices 20%', '−15 pts', true], ['Supply costs +15%', '−19 pts', true], ['Festive season +25%', '+0 pts', false]]
  return (
    <div className="vy-viz vy-viz--stress">
      {s.map(([l, d, on]) => <span key={l} className={on ? 'on' : ''}><i />{l}<small className="num">{d}</small></span>)}
    </div>
  )
}

export function RouterViz() {
  const ps = ['Groq', 'Gemini', 'Claude', 'Local']
  return (
    <div className="vy-viz vy-viz--route">
      {ps.map((p, i) => (
        <span key={p} className={i === 0 ? 'down' : i === 1 ? 'on' : ''}>
          <i />{p}<small>{i === 0 ? 'timed out' : i === 1 ? 'answered · 410 ms' : 'standby'}</small>
        </span>
      ))}
    </div>
  )
}

export function PrivacyViz() {
  return (
    <div className="vy-viz vy-viz--rows">
      {['your rows', 'your rows', 'not yours', 'your rows'].map((r, i) => (
        <span key={i} className={r === 'not yours' ? 'off' : ''}>{r === 'not yours' ? 'hidden by row-level security' : 'visible to you'}</span>
      ))}
    </div>
  )
}

export function StrategyViz() {
  // six plans on the same futures; the pick is the safest one that still grows
  const s = [['Lean launch', 47], ['Balanced', 67], ['Aggressive', 72], ['Premium', 66], ['Value', 50], ['Raise at M6', 79]]
  return (
    <div className="vy-viz vy-viz--strat">
      {s.map(([l, v]) => (
        <span key={l} className={l === 'Aggressive' ? 'on' : l === 'Raise at M6' ? 'dim' : ''}>
          <small>{l}</small><i style={{ '--w': v + '%' }} /><b className="num">{v}%</b>
        </span>
      ))}
    </div>
  )
}

export function PanelViz() {
  // Van Westendorp: too cheap falls, too expensive rises; the gap is the acceptable range
  return (
    <svg className="vy-viz" viewBox="0 0 260 120" aria-hidden="true">
      <rect x="92" y="14" width="96" height="92" fill="currentColor" opacity=".07" rx="4" />
      <path d="M16 20 C 50 22, 70 70, 100 104" fill="none" stroke="currentColor" strokeWidth="1.4" strokeDasharray="4 4" opacity=".6" />
      <path d="M150 104 C 190 80, 210 30, 244 20" fill="none" stroke="currentColor" strokeWidth="1.4" strokeDasharray="4 4" />
      <path d="M16 104 C 60 100, 80 30, 120 20" fill="none" stroke="currentColor" strokeWidth="1.4" opacity=".6" />
      <path d="M130 20 C 170 30, 200 100, 244 104" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <text x="140" y="68" textAnchor="middle" fontSize="10" fill="currentColor" opacity=".7" fontFamily="var(--font-mono)">₹147 – ₹289</text>
    </svg>
  )
}

export function CouncilViz() {
  const seats = ['Executioner', 'Customer Microscope', 'Positioning Forge', 'Pricing Adversary']
  return (
    <div className="vy-viz vy-viz--council">
      <div className="vy-council__seats">{seats.map((s) => <span key={s}><i />{s}</span>)}</div>
      <div className="vy-council__judge"><small>Committee verdict</small><b>Unproven</b><em>capped by the simulation</em></div>
    </div>
  )
}
