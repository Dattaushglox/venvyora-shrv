import { Suspense, useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Bell, Inbox, Menu, Search, RefreshCw, Clock } from 'lucide-react'
import Sidebar from './Sidebar.jsx'
import { titleFor } from '../../features/registry.js'
import { Circle } from '../ui/index.jsx'
import { useAuth } from '../../lib/auth.jsx'

/** NSE cash market: Mon–Fri, 09:15–15:30 IST. Real logic, no fake ticker. */
function market(now) {
  const ist = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }))
  const d = ist.getDay(), m = ist.getHours() * 60 + ist.getMinutes()
  const open = d > 0 && d < 6 && m >= 555 && m < 930
  return { open, time: ist.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) }
}

function Pill({ children, className = '' }) {
  return <div className={'flex h-12 items-center gap-2.5 rounded-full bg-sheet pl-1.5 pr-4 shadow-[0_0_0_1px_var(--color-rule)] ' + className}>{children}</div>
}

export default function AppShell() {
  const [open, setOpen] = useState(false)
  const [now, setNow] = useState(new Date())
  const { pathname } = useLocation()
  const { demo } = useAuth()
  const title = titleFor(pathname) || 'Venvyora'
  const mk = market(now)

  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(t) }, [])
  useEffect(() => { document.title = `${title} · Venvyora` }, [title])

  return (
    <div className="print-reset flex h-full min-h-0 p-2 sm:p-3">
      {/* the frame — everything lives inside one rounded surface, like the reference */}
      <div className="print-reset flex min-h-0 w-full gap-3 rounded-[var(--radius-frame)] bg-frame p-3 shadow-[0_0_0_1px_rgb(255_255_255/.7)_inset,0_30px_80px_-40px_rgb(14_14_16/.25)]">
        <Sidebar open={open} onClose={() => setOpen(false)} />

        <main className="print-reset flex min-w-0 flex-1 flex-col">
          <header className="app-chrome flex flex-wrap items-center gap-3 px-1 pb-4 pt-1 sm:px-3">
            <button className="lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Circle><Menu size={17} /></Circle></button>
            <h1 className="mr-auto text-[34px] font-normal leading-none tracking-[-.045em] sm:text-[40px]">{title}</h1>

            <Pill className="hidden xl:flex">
              <Circle ink size={36}><RefreshCw size={15} /></Circle>
              <span className="text-[13px] leading-tight">
                {demo ? 'Demo mode' : 'Supabase'}<br />
                <span className="text-ink-3">{demo ? 'data in this browser' : 'connected'}</span>
              </span>
            </Pill>
            <Pill className="hidden md:flex">
              <Clock size={16} className="ml-2 text-ink-2" />
              <span className="num text-[13px]">{mk.time}</span>
              <span className="h-5 w-px bg-rule" />
              <span className="flex items-center gap-1.5 text-[13px]">
                <i className={'size-1.5 rounded-full ' + (mk.open ? 'bg-up' : 'bg-ink-3')} />
                NSE {mk.open ? 'open' : 'closed'}
              </span>
            </Pill>
            <Pill className="hidden w-[260px] sm:flex">
              <Circle ink size={36}><Search size={15} /></Circle>
              <input placeholder="Search transactions…" className="w-full bg-transparent text-[13px] outline-none placeholder:text-ink-3" />
              <kbd className="num hidden rounded-md bg-wash px-1.5 py-0.5 text-[11px] text-ink-3 2xl:block">⌘K</kbd>
            </Pill>
            <button className="relative" aria-label="Notifications">
              <Circle size={48}><Bell size={17} strokeWidth={1.7} /></Circle>
              <span className="absolute right-3 top-3 size-2 rounded-full bg-down ring-2 ring-sheet" />
            </button>
            <button className="relative" aria-label="Inbox, 3 unread">
              <Circle size={48}><Inbox size={17} strokeWidth={1.7} /></Circle>
              <span className="num absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-ink px-1 text-[10px] text-white ring-2 ring-frame">+3</span>
            </button>
          </header>

          <div className="print-reset min-h-0 flex-1 overflow-y-auto px-1 pb-3 sm:px-3">
            <Suspense fallback={<div className="grid h-40 place-items-center text-[13px] text-ink-3">Loading…</div>}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  )
}
