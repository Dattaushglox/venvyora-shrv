// Small monochrome diagrams for the feature bento. SVG only, currentColor, no stock icons.
export function SortViz() {
  const chips = [['Food', 94], ['Cloud', 97], ['Rent', 99], ['Transport', 91], ['Revenue', 98], ['Software', 99]]
  return (
    <div className="vy-viz vy-viz--chips">
      {chips.map(([c, p]) => (
        <span key={c}>{c}<small className="num">{p}%</small></span>
      ))}
    </div>
  )
}

export function OutlierViz() {
  // a calm cloud of points and one that isn't
  const pts = [[30,70],[44,64],[52,74],[61,60],[70,69],[80,62],[92,71],[104,58],[116,66],[128,61],[140,72],[152,63],[164,68],[176,59],[188,66],[200,61],[212,70],[224,64]]
  return (
    <svg className="vy-viz" viewBox="0 0 260 120" aria-hidden="true">
      <line x1="16" y1="100" x2="244" y2="100" stroke="currentColor" strokeOpacity=".15" />
      {pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3" fill="currentColor" opacity=".35" />)}
      <circle cx="236" cy="20" r="5" fill="currentColor" />
      <circle cx="236" cy="20" r="12" fill="none" stroke="currentColor" strokeOpacity=".4" className="vy-ping" />
      <text x="168" y="24" fontSize="10" fill="currentColor" opacity=".7" fontFamily="var(--font-mono)">11× usual</text>
    </svg>
  )
}

export function ForecastViz() {
  return (
    <svg className="vy-viz" viewBox="0 0 260 120" aria-hidden="true">
      <path d="M150 54 C 180 44, 210 40, 244 28 L 244 62 C 210 70, 180 72, 150 66 Z" fill="currentColor" opacity=".08" />
      <path d="M16 92 C 40 86, 60 90, 80 78 S 120 70, 150 60" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M150 60 C 180 56, 210 54, 244 45" fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="4 4" />
      <line x1="150" y1="14" x2="150" y2="104" stroke="currentColor" strokeOpacity=".2" />
      <text x="156" y="22" fontSize="10" fill="currentColor" opacity=".6" fontFamily="var(--font-mono)">next 3 months</text>
    </svg>
  )
}

export function ScoreViz() {
  // 300..900 arc, needle at 742
  const v = (742 - 300) / 600
  const a = Math.PI * (1 - v)
  const x = 130 + 80 * Math.cos(a), y = 104 - 80 * Math.sin(a)
  return (
    <svg className="vy-viz" viewBox="0 0 260 120" aria-hidden="true">
      <path d="M50 104 A 80 80 0 0 1 210 104" fill="none" stroke="currentColor" strokeOpacity=".14" strokeWidth="8" strokeLinecap="round" />
      <path d={`M50 104 A 80 80 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}`} fill="none" stroke="currentColor" strokeWidth="8" strokeLinecap="round" />
      <text x="130" y="96" textAnchor="middle" fontSize="26" fill="currentColor" fontFamily="var(--font-mono)">742</text>
      <text x="50" y="118" textAnchor="middle" fontSize="9" fill="currentColor" opacity=".5" fontFamily="var(--font-mono)">300</text>
      <text x="210" y="118" textAnchor="middle" fontSize="9" fill="currentColor" opacity=".5" fontFamily="var(--font-mono)">900</text>
    </svg>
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
