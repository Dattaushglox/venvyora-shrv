import { NavLink } from 'react-router-dom'
import { LogOut, X } from 'lucide-react'
import { navFor, urlOf } from '../../features/registry.js'
import Mark from '../Mark.jsx'
import { cx } from '../ui/index.jsx'
import { useAuth } from '../../lib/auth.jsx'

// The menu is built from src/features (each folder's index.js). Nothing to edit here.
export default function Sidebar({ open, onClose }) {
  const { name, signOut } = useAuth()
  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-black/25 lg:hidden" onClick={onClose} />}
      <aside
        className={cx(
          'app-chrome card z-40 flex w-[212px] shrink-0 flex-col px-3 py-5 transition-transform duration-300',
          'fixed inset-y-3 left-3 lg:static',
          open ? 'translate-x-0' : '-translate-x-[120%] lg:translate-x-0'
        )}
      >
        <div className="flex items-center gap-2.5 px-3">
          <Mark size={20} />
          <span className="text-[16px] font-semibold tracking-tight">Venvyora</span>
          <button onClick={onClose} className="ml-auto lg:hidden" aria-label="Close menu"><X size={18} /></button>
        </div>

        <nav className="mt-8 flex-1 overflow-y-auto" aria-label="App">
          <p className="mb-2 px-3 text-[11px] font-medium uppercase tracking-[.1em] text-ink-3">Workspace</p>
          <ul className="space-y-1">
            {navFor('workspace').map((f) => { const Icon = f.icon; const to = urlOf(f); return (
              <li key={f.id}>
                <NavLink
                  to={to}
                  end={!f.path}
                  onClick={onClose}
                  className={({ isActive }) =>
                    cx('flex h-10 items-center gap-3 rounded-full px-3 text-[14px] transition-colors',
                      isActive ? 'bg-ink text-white' : 'text-ink-2 hover:bg-black/[.04] hover:text-ink')
                  }
                >
                  <Icon size={17} strokeWidth={1.7} />
                  {f.label}
                </NavLink>
              </li>
            ) })}
          </ul>
          <p className="mb-2 mt-7 px-3 text-[11px] font-medium uppercase tracking-[.1em] text-ink-3">System</p>
          {navFor('system').map(({ id, label, icon: Icon, ...f }) => (
            <NavLink key={id} to={urlOf(f)} onClick={onClose} className={({ isActive }) => cx('flex h-9 items-center gap-3 rounded-full px-3 text-[13px]', isActive ? 'bg-ink text-white' : 'text-ink-3 hover:bg-black/[.04] hover:text-ink')}>
              <Icon size={15} strokeWidth={1.7} /> {label}
            </NavLink>
          ))}
        </nav>

        <div className="mt-6 flex flex-col items-center gap-2 border-t border-rule pt-5 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-ink text-lg font-medium text-white">{name?.[0]?.toUpperCase()}</span>
          <span className="max-w-full truncate text-[13.5px] font-medium">{name}</span>
          <button onClick={signOut} className="inline-flex items-center gap-1.5 text-[12.5px] text-ink-3 hover:text-ink">
            <LogOut size={13} /> Sign out
          </button>
        </div>
      </aside>
    </>
  )
}
