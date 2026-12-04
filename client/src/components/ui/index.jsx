// Venvyora UI kit. Desk surface: white sheets on a bone frame, ink as the only accent.
// Rules: hairlines not shadows · pills for controls · mono for every figure · colour = meaning.
import clsx from 'clsx'

export const cx = clsx

export function Card({ className, children, as: Tag = 'div', ...p }) {
  return <Tag className={cx('card p-5', className)} {...p}>{children}</Tag>
}

export function InkCard({ className, children, silk, ...p }) {
  return <div className={cx('card-ink p-5', silk && 'silk', className)} {...p}>{children}</div>
}

export function CardHead({ title, meta, children, className }) {
  return (
    <div className={cx('mb-4 flex items-start justify-between gap-3', className)}>
      <div>
        <h3 className="text-[15px] font-medium tracking-tight">{title}</h3>
        {meta && <p className="mt-0.5 text-[13px] text-ink-3">{meta}</p>}
      </div>
      {children}
    </div>
  )
}

export function Button({ variant = 'ink', size = 'md', className, children, ...p }) {
  const v = {
    ink: 'bg-ink text-white hover:bg-[#26262b]',
    white: 'bg-sheet text-ink shadow-[0_0_0_1px_var(--color-rule)] hover:shadow-[0_0_0_1px_var(--color-rule-2)]',
    ghost: 'text-ink-2 hover:bg-black/[.04] hover:text-ink',
    invert: 'bg-white text-ink hover:bg-white/90',
  }[{ glass: 'white', outline: 'white' }[variant] || variant]
  const s = { sm: 'h-8 px-3 text-[13px]', md: 'h-10 px-4 text-sm', lg: 'h-12 px-6 text-[15px]' }[size]
  return (
    <button
      className={cx('inline-flex items-center justify-center gap-2 rounded-full font-medium transition-[background,box-shadow,transform] duration-200 active:scale-[.98] disabled:opacity-50', v, s, className)}
      {...p}
    >
      {children}
    </button>
  )
}

/** Round icon control. `ink` = the black circle used in the reference pills. */
export function Circle({ ink, size = 40, className, children, ...p }) {
  return (
    <span
      className={cx('grid shrink-0 place-items-center rounded-full', ink ? 'bg-ink text-white' : 'bg-sheet text-ink shadow-[0_0_0_1px_var(--color-rule)]', className)}
      style={{ width: size, height: size }}
      {...p}
    >
      {children}
    </span>
  )
}

export function IconButton({ active, className, children, ...p }) {
  return (
    <button
      className={cx('grid size-10 place-items-center rounded-full transition', active ? 'bg-ink text-white' : 'bg-sheet text-ink shadow-[0_0_0_1px_var(--color-rule)] hover:shadow-[0_0_0_1px_var(--color-rule-2)]', className)}
      {...p}
    >
      {children}
    </button>
  )
}

export function Badge({ tone = 'ink', className, children }) {
  const t = {
    ink: 'bg-ink text-white',
    soft: 'bg-wash text-ink-2 shadow-[inset_0_0_0_1px_var(--color-rule)]',
    up: 'bg-[#e8f2ec] text-up',
    warn: 'bg-[#f8eedf] text-warn',
    down: 'bg-[#f8e9e7] text-down',
  }[tone]
  return <span className={cx('inline-flex h-6 min-w-6 items-center justify-center gap-1 rounded-full px-2 text-[12px] font-medium', t, className)}>{children}</span>
}

export function Input({ className, icon: Icon, ...p }) {
  return (
    <label className={cx('flex h-10 items-center gap-2 rounded-full bg-sheet px-4 shadow-[inset_0_0_0_1px_var(--color-rule-2)] focus-within:shadow-[inset_0_0_0_1.5px_var(--color-ink)]', className)}>
      {Icon && <Icon size={16} className="text-ink-3" />}
      <input className="w-full bg-transparent text-sm outline-none placeholder:text-ink-3" {...p} />
    </label>
  )
}

export function Progress({ value = 0, dark, label }) {
  return (
    <div>
      {label && (
        <div className={cx('mb-2 flex justify-between text-[11px] uppercase tracking-[.08em]', dark ? 'text-white/50' : 'text-ink-3')}>
          <span>{label}</span><span className="num">{value}%</span>
        </div>
      )}
      <div className={cx('h-[3px] w-full rounded-full', dark ? 'bg-white/15' : 'bg-rule')}>
        <div className={cx('h-full rounded-full transition-[width] duration-700', dark ? 'bg-white' : 'bg-ink')} style={{ width: `${value}%` }} />
      </div>
    </div>
  )
}

export function Stat({ label, value, delta, icon: Icon, hint }) {
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <span className="text-[13px] text-ink-2">{label}</span>
        {Icon && <Circle size={32}><Icon size={15} strokeWidth={1.7} /></Circle>}
      </div>
      <div className="num text-[30px] font-normal leading-none tracking-[-.04em]">{value}</div>
      <div className="flex items-center gap-2 text-[12.5px] text-ink-3">
        {delta !== undefined && <Badge tone={delta >= 0 ? 'up' : 'down'}><span className="num">{delta >= 0 ? '+' : ''}{delta}%</span></Badge>}
        {hint}
      </div>
    </Card>
  )
}

/** Inside-page toolbar: optional subtitle on the left, actions on the right. Page titles live in the shell. */
export function PageHeader({ subtitle, actions }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      {subtitle ? <p className="text-[14px] text-ink-2">{subtitle}</p> : <span />}
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  )
}

export function Segmented({ options, value, onChange, className }) {
  return (
    <div className={cx('inline-flex rounded-full bg-black/[.045] p-1', className)}>
      {options.map((o) => (
        <button
          key={o}
          onClick={() => onChange(o)}
          className={cx('h-8 rounded-full px-3.5 text-[13px] transition', value === o ? 'bg-sheet text-ink shadow-[0_1px_2px_rgb(0_0_0/.06),0_0_0_1px_var(--color-rule)]' : 'text-ink-3 hover:text-ink')}
        >
          {o}
        </button>
      ))}
    </div>
  )
}

export function Avatars({ names = [], size = 26, dark }) {
  return (
    <span className="flex">
      {names.map((n, i) => (
        <span
          key={n + i}
          title={n}
          className={cx('grid place-items-center rounded-full text-[10px] font-semibold', dark ? 'bg-[#2a2a2f] text-white ring-2 ring-ink' : 'bg-[#e4e4e8] text-ink-2 ring-2 ring-sheet')}
          style={{ width: size, height: size, marginLeft: i ? -8 : 0 }}
        >
          {n.split(' ').map((w) => w[0]).join('').slice(0, 2)}
        </span>
      ))}
    </span>
  )
}

export function Empty({ title, hint }) {
  return (
    <div className="grid place-items-center rounded-[var(--radius-card)] border border-dashed border-rule-2 p-12 text-center">
      <div className="text-[15px] font-medium">{title}</div>
      {hint && <div className="mt-1 text-sm text-ink-3">{hint}</div>}
    </div>
  )
}
