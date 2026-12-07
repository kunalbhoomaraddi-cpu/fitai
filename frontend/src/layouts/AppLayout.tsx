import clsx from 'clsx'
import { Bell, Bot, CalendarCheck, Camera, ChartLine, Dumbbell, LayoutDashboard, LogOut, Menu, Salad, Settings, Timer, Trophy, Users, UtensilsCrossed, X, Hand } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Badge, Logo } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { buddyApi, progressApi } from '../services/fitai'
import { useKeyboardOpen } from '../hooks/useViewport'
import type { Achievement, BuddyNudge } from '../types'
import { greeting, longToday } from '../utils/format'

export const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/coach', label: 'Coach', short: 'Coach', icon: Bot },
  { to: '/diet', label: 'Meal plan', short: 'Meals', icon: Salad },
  { to: '/workouts', label: 'Workouts', short: 'Workouts', icon: Dumbbell },
  { to: '/timer', label: 'Interval timer', short: 'Timer', icon: Timer },
  { to: '/nutrition', label: 'Food log', short: 'Food', icon: UtensilsCrossed },
  { to: '/progress', label: 'Progress', short: 'Progress', icon: ChartLine },
  { to: '/photos', label: 'Progress photos', short: 'Photos', icon: Camera },
  { to: '/checkins', label: 'Weekly check-in', short: 'Check-in', icon: CalendarCheck },
  { to: '/buddies', label: 'Workout buddies', short: 'Buddies', icon: Users },
  { to: '/settings', label: 'Settings', icon: Settings },
]
const MOBILE = ['/dashboard', '/coach', '/workouts', '/nutrition', '/progress']

function Avatar({ name, size = 'h-9 w-9' }: { name: string; size?: string }) {
  const initials = name.split(' ').map(s => s[0]).slice(0, 2).join('').toUpperCase()
  return <div className={clsx('flex shrink-0 items-center justify-center rounded-full bg-lime font-sans text-sm font-bold text-ink-950', size)}>{initials}</div>
}

function SideNav({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-4 pt-5 lg:pb-6 lg:pt-6"><Logo /></div>
      <nav className="flex-1 space-y-1 px-3" aria-label="Main">
        {NAV.map(({ to, label, icon: I }) => (
          <NavLink key={to} to={to} onClick={onNavigate}
            className={({ isActive }) => clsx('group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition lg:py-2.5 lg:text-[14px]',
              isActive ? 'bg-white/[0.06] text-fg' : 'text-fg-muted hover:bg-white/[0.03] hover:text-fg')}>
            {({ isActive }) => (<>
              {isActive && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-lime" />}
              <I className={clsx('h-[18px] w-[18px] transition', isActive ? 'text-lime' : 'text-fg-dim group-hover:text-fg-muted')} />
              {label}
                          </>)}
          </NavLink>
        ))}
      </nav>
      <div className="m-3 hidden rounded-2xl border border-line bg-ink-850 p-4 lg:block">
        <p className="text-[13px] font-semibold text-fg">Stuck on something?</p>
        <p className="mt-1 text-xs leading-relaxed text-fg-muted">Ask about calories, a plateau or today's workout. The coach checks your logs first.</p>
        <button onClick={() => { navigate('/coach'); onNavigate?.() }} className="mt-1 inline-flex min-h-10 items-center gap-1.5 text-[13px] font-semibold text-lime hover:underline lg:mt-3 lg:min-h-0 lg:text-xs">
          <Bot className="h-3.5 w-3.5" /> Ask the coach
        </button>
      </div>
      <div className="flex items-center gap-3 border-t border-line-soft px-4 py-4">
        <Avatar name={user?.full_name || 'F'} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-fg">{user?.full_name}</p>
          <p className="truncate text-xs text-fg-dim">{user?.is_demo ? 'Demo account' : user?.email}</p>
        </div>
        <button onClick={logout} aria-label="Log out" title="Log out" className="flex h-11 w-11 items-center justify-center rounded-lg text-fg-dim lg:h-8 lg:w-8 hover:bg-white/5 hover:text-coral"><LogOut className="h-4 w-4" /></button>
      </div>
    </div>
  )
}

function Notifications() {
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<Achievement[]>([])
  const [nudges, setNudges] = useState<BuddyNudge[]>([])
  const [nudgesSeen, setNudgesSeen] = useState(true)
  const ref = useRef<HTMLDivElement>(null)
  const loc = useLocation()
  const navigate = useNavigate()
  const isDash = loc.pathname === '/dashboard' || loc.pathname === '/progress' || loc.pathname === '/workouts'
  useEffect(() => {
    if (isDash || items.length === 0) progressApi.achievements().then(setItems).catch(() => undefined)
    if (isDash || loc.pathname === '/buddies') buddyApi.overview().then(o => { setNudges(o.nudges); setNudgesSeen(o.nudges.length === 0) }).catch(() => undefined)
  }, [isDash, loc.pathname === '/buddies']) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h)
  }, [])
  const unlocked = items.filter(a => a.unlocked).sort((a, b) => (b.unlocked_at || '').localeCompare(a.unlocked_at || ''))
  const unseen = unlocked.filter(a => !a.seen).length + (nudgesSeen ? 0 : nudges.length)
  const toggle = () => {
    setOpen(o => !o)
    if (unlocked.some(a => !a.seen)) progressApi.markSeen().then(() => setItems(s => s.map(a => ({ ...a, seen: true })))).catch(() => undefined)
    if (!nudgesSeen) buddyApi.nudgesSeen().then(() => setNudgesSeen(true)).catch(() => undefined)
  }
  return (
    <div className="relative" ref={ref}>
      <button aria-label={unseen ? `Notifications, ${unseen} new` : 'Notifications'} onClick={toggle}
        className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-ink-850 text-fg-muted transition hover:text-fg">
        <Bell className="h-[18px] w-[18px]" />
        {unseen > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-lime px-1 text-[10px] font-bold text-ink-950">{unseen}</span>}
      </button>
      {open && (
        <div className="fixed inset-x-3 top-[calc(env(safe-area-inset-top)+4.25rem)] z-50 max-h-[70dvh] animate-pop overflow-y-auto overscroll-contain rounded-2xl border border-line bg-ink-850 p-2 shadow-pop sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-80">
          {nudges.length > 0 && <>
            <p className="px-3 pb-2 pt-2 text-[13px] font-semibold text-fg-muted">From your buddies</p>
            {nudges.slice(0, 3).map(n => (
              <button key={n.id} onClick={() => { setOpen(false); navigate('/workouts') }} className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-white/[0.03]">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-lime/10 text-lime"><Hand className="h-4 w-4" /></div>
                <div className="min-w-0"><p className="text-sm font-medium text-fg">{n.from_name} nudged you to train</p><p className="text-xs text-fg-muted">Tap to start a workout</p></div>
              </button>
            ))}
          </>}
          <p className="px-3 pb-2 pt-2 text-[13px] font-semibold text-fg-muted">Achievements</p>
          {unlocked.length === 0 && <p className="px-3 pb-3 text-sm text-fg-muted">Complete a workout or log a weigh-in to earn your first badge.</p>}
          {unlocked.slice(0, 6).map(a => (
            <div key={a.code} className="flex items-start gap-3 rounded-xl px-3 py-2.5 hover:bg-white/[0.03]">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-lime/10 text-lime"><Trophy className="h-4 w-4" /></div>
              <div className="min-w-0"><p className="text-sm font-medium text-fg">{a.title}</p><p className="text-xs text-fg-muted">{a.description}</p></div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default function AppLayout() {
  const { user } = useAuth()
  const [drawer, setDrawer] = useState(false)
  const loc = useLocation()
  const navigate = useNavigate()
  useEffect(() => { setDrawer(false); window.scrollTo({ top: 0 }) }, [loc.pathname])
  useEffect(() => { // the phone menu: Escape closes it, and the page behind doesn't scroll
    if (!drawer) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setDrawer(false)
    document.addEventListener('keydown', k); document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = '' }
  }, [drawer])
  const first = user?.full_name.split(' ')[0] ?? ''
  const isCoach = loc.pathname === '/coach'
  const kb = useKeyboardOpen()
  // Sticky things inside pages (like the rest timer) sit just below the header, whatever its height
  const headerRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = headerRef.current; if (!el || !('ResizeObserver' in window)) return
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--app-header', `${Math.round(el.getBoundingClientRect().height)}px`))
    ro.observe(el); return () => ro.disconnect()
  }, [])
  return (
    <div className="min-h-screen overflow-x-clip">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[260px] border-r border-line-soft bg-ink-900 lg:block"><SideNav /></aside>
      {drawer && (
        <div className="fixed inset-0 z-[60] lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-black/70" onClick={() => setDrawer(false)} />
          <aside role="dialog" aria-modal="true" aria-label="Menu" className="absolute inset-y-0 left-0 w-[min(280px,85vw)] animate-fade-up overflow-y-auto border-r border-line bg-ink-900 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
            <button onClick={() => setDrawer(false)} aria-label="Close menu" className="absolute right-2 top-[calc(env(safe-area-inset-top)+1rem)] flex h-11 w-11 items-center justify-center rounded-xl text-fg-muted hover:text-fg"><X className="h-5 w-5" /></button>
            <SideNav onNavigate={() => setDrawer(false)} />
          </aside>
        </div>
      )}
      <div className="lg:pl-[260px]">
        <header ref={headerRef} className="sticky top-0 z-30 border-b border-line-soft bg-ink-950/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button className="-ml-2 flex h-11 w-11 items-center justify-center rounded-xl text-fg-muted hover:text-fg lg:hidden" onClick={() => setDrawer(true)} aria-label="Open menu" aria-expanded={drawer}><Menu className="h-5 w-5" /></button>
            <div className="lg:hidden"><Logo compact /></div>
            <div className="hidden min-w-0 sm:block">
              <p className="truncate text-[15px] font-semibold text-fg">{greeting()}, {first}</p>
              <p className="text-xs text-fg-dim">{longToday()}</p>
            </div>
            <div className="ml-auto flex items-center gap-2.5">
              {user?.is_demo && <Badge tone="amber" className="hidden sm:inline-flex">Demo: sample data</Badge>}
              <Notifications />
              <button onClick={() => navigate('/settings')} aria-label="Profile and settings" className="rounded-full"><Avatar name={user?.full_name || 'F'} size="h-10 w-10" /></button>
            </div>
          </div>
          {user?.is_demo && <div className="border-t border-amber/20 bg-amber/[0.06] px-4 py-1.5 text-center text-[12px] text-amber sm:hidden">Demo: your changes are deleted after a few hours</div>}
        </header>
        <main className={clsx('mx-auto max-w-[1400px] px-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:pb-12', isCoach ? 'max-lg:pb-0 pt-4' : 'pt-6 sm:pt-8')}>
          <div key={loc.pathname} className="page-enter"><Outlet /></div>
        </main>
      </div>
      <nav className={clsx('fixed inset-x-0 bottom-0 z-40 border-t border-line-soft bg-ink-900/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden', kb && 'hidden')} aria-label="Mobile">
        <div className="grid grid-cols-5">
          {NAV.filter(n => MOBILE.includes(n.to)).map(({ to, label, short, icon: I }) => (
            <NavLink key={to} to={to} className={({ isActive }) => clsx('flex min-h-14 flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition', isActive ? 'text-lime' : 'text-fg-dim')}>
              {({ isActive }) => (<><span className={clsx('flex h-7 w-12 items-center justify-center rounded-full transition', isActive && 'bg-lime/10')}><I className="h-[19px] w-[19px]" /></span>{short ?? label}</>)}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
