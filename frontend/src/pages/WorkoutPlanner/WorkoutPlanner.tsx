import clsx from 'clsx'
import { Timer as TimerIcon, ArrowLeftRight, Link2, NotebookPen, Bookmark, BookmarkPlus, Calculator, ListChecks, BookmarkCheck, CalendarDays, Check, ChevronDown, Clock, Dumbbell, Flag, History, Info, Pause, Play, Plus, Sparkles, Timer, Trash2, TrendingUp, Trophy, X } from 'lucide-react'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ProgramCard } from '../../components/workout/ProgramCard'
import { Badge, Bar, Button, Card, CardHeader, Celebration, Chip, EmptyState, ErrorState, Label, Modal, Notice, PageHeader, Photo, Ring, Segmented, Select, Skeleton, Switch } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useAsync } from '../../hooks/useAsync'
import { ExerciseDemoModal, demoFor, demoImg } from '../../components/workout/ExerciseDemo'
import { CalendarRow } from '../../components/workout/CalendarReminders'
import { LiftProgress } from '../../components/workout/LiftProgress'
import { MuscleMap } from '../../components/workout/MuscleMap'
import { RoutinesTab } from '../../components/workout/Routines'
import { TrainingHistory } from '../../components/workout/TrainingHistory'
import { NumCell } from '../../components/workout/NumCell'
import { SwapExercise } from '../../components/workout/SwapExercise'
import { firstReps, targetText } from '../../utils/workout'
import { routineApi, workoutApi } from '../../services/fitai'
import type { Exercise, Routine, SetEntry, SetKind, Units, WorkoutPlan, WorkoutSession } from '../../types'
import { PlateCalculator } from '../../components/workout/PlateCalculator'
import { gearOf } from '../../utils/plates'
import { cap, EQUIPMENT, fmtLiftSet, GOAL_LABEL, liftShow, liftToKg, MUSCLES, planTitle, shortDate, weightUnit } from '../../utils/format'

const SPLITS: [string, string, string][] = [
  ['auto', 'Smart pick', 'FitAI chooses the best split'], ['push_pull_legs', 'Push / Pull / Legs', 'Classic hypertrophy split'],
  ['upper_lower', 'Upper / Lower', 'Balanced strength & volume'], ['full_body', 'Full Body', 'Efficient, high frequency'],
  ['beginner', 'Beginner Routine', 'Foundational movements'], ['muscle_building', 'Muscle Building', 'Volume-focused'],
  ['fat_loss', 'Fat Loss', 'Strength + conditioning'], ['custom', 'Custom Routine', 'Choose target muscles'],
]
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
// Default weekdays for N training days (same as the backend), used until the user picks their own.
const DEFAULT_DAYS: Record<number, string[]> = { 1: ['Mon'], 2: ['Mon', 'Thu'], 3: ['Mon', 'Wed', 'Fri'], 4: ['Mon', 'Tue', 'Thu', 'Fri'], 5: ['Mon', 'Tue', 'Wed', 'Fri', 'Sat'], 6: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] }
const todayName = () => WEEK[(new Date().getDay() + 6) % 7]
const byWeek = (a: string, b: string) => WEEK.indexOf(a) - WEEK.indexOf(b)
const toggleDay = (list: string[], d: string) => (list.includes(d) ? list.filter(x => x !== d) : [...list, d]).sort(byWeek)
const ACH: Record<string, string> = { first_workout: 'First Rep', five_workouts: 'Momentum', streak_7: 'Seven Strong' }

function nextWorkoutIndex(plan: WorkoutPlan): number {
  const t = WEEK.indexOf(todayName())
  for (let k = 0; k < 7; k++) {
    const i = plan.days.findIndex(d => d.weekday === WEEK[(t + k) % 7])
    if (i >= 0) return i
  }
  return 0
}

function ExerciseRow({ e, index, session, onToggle, prev, onLog, onSwap, units = 'metric', prevNote, onNote, onSuperset, linkedFromPrev, rpe }: { e: Exercise; index: number; session?: boolean; onToggle?: () => void; prev?: SetEntry[]; onLog?: (log: SetEntry[], tickedNow: boolean) => void; onSwap?: () => void; units?: Units; prevNote?: string; onNote?: (note: string) => void; onSuperset?: () => void; linkedFromPrev?: boolean; rpe?: boolean }) {
  const [open, setOpen] = useState(false)
  const [noting, setNoting] = useState(false)
  const [demoOpen, setDemoOpen] = useState(false)
  const [calcOpen, setCalcOpen] = useState(false)
  const hasDemo = !!demoFor(e.exercise_id)
  // Warm-up and plate help for loaded lifts (not bodyweight or timed holds)
  const weighted = !(e.equipment.length > 0 && e.equipment.every(q => q === 'bodyweight')) && !/sec/i.test(e.reps)
  const startKg = e.target?.kg ?? [...(e.set_log ?? [])].reverse().find(x => x.kg != null)?.kg ?? null
  return (
    <div id={`ex-${index}`} className={clsx('group scroll-mt-[calc(var(--app-header,4rem)+6rem)] overflow-hidden rounded-2xl border transition', e.completed ? 'border-lime/40 bg-lime/[0.03]' : 'border-line bg-ink-900/60 hover:border-line-strong', (e.superset_next || linkedFromPrev) && 'border-l-[3px] border-l-sky/70')}>
      {/* Phones: photo, name and tick on one row, the action buttons on a full-width row under them.
          Wider screens: the actions sit under the name, between the photo and the tick. */}
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2.5 p-3 pr-4">
        <button onClick={() => setDemoOpen(true)} aria-label={`Watch ${e.name} demo`} className="relative h-20 w-16 shrink-0 overflow-hidden rounded-xl sm:row-span-2 sm:h-24 sm:w-20">
          {hasDemo ? <img src={demoImg(e.exercise_id, 1)} alt="" loading="lazy" className="absolute inset-0 h-full w-full bg-snow object-cover" />
            : <Photo name={e.image} alt={`${e.muscle} illustration`} className="absolute inset-0" overlay={false} />}
          <span className="absolute inset-0 flex items-center justify-center bg-black/25 opacity-90 transition group-hover:bg-black/40">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-snow"><Play className="ml-0.5 h-3.5 w-3.5" /></span>
          </span>
        </button>
        <div className="min-w-0 self-end sm:self-auto">
          <div className="flex items-baseline gap-2"><span className="shrink-0 text-[11px] tabular-nums text-fg-dim">{String(index + 1).padStart(2, '0')}</span><p className="line-clamp-2 text-[15px] font-semibold leading-snug">{e.name}</p></div>
          <p className="mt-0.5 text-xs capitalize text-fg-muted">{e.muscle}{e.secondary.length ? `, ${e.secondary.slice(0, 2).join(', ')}` : ''}</p>
          <div className="mt-2 flex flex-wrap gap-1.5 text-[11.5px]">
            <span className={clsx('rounded-md px-2 py-0.5 tabular-nums', e.deload ? 'bg-sky/10 text-sky' : 'bg-white/[0.05]')}>{e.deload && e.planned_sets ? `${e.sets} of ${e.planned_sets} sets` : `${e.sets} sets`}</span>
            <span className="rounded-md bg-white/[0.05] px-2 py-0.5 tabular-nums">{e.reps} reps</span>
            <span className="flex items-center gap-1 rounded-md bg-white/[0.05] px-2 py-0.5 tabular-nums"><Timer className="h-3 w-3" />{e.rest_seconds}s</span>
          </div>
        </div>
        {session ? (
          <button onClick={onToggle} aria-label={e.completed ? 'Mark exercise not done' : 'Mark every set done'} title={e.completed ? 'Mark not done' : 'Mark all sets done'} className={clsx('flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 transition sm:row-span-2 sm:h-9 sm:w-9', e.completed ? 'border-lime bg-lime text-ink-950' : 'border-line-strong text-transparent hover:border-lime/60')}><Check className="h-4 w-4" /></button>
        ) : (
          <button onClick={() => setOpen(o => !o)} aria-label="Instructions" aria-expanded={open} className="-mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg sm:row-span-2 sm:h-9 sm:w-9 text-fg-dim hover:bg-white/5 hover:text-fg"><ChevronDown className={clsx('h-4 w-4 transition', open && 'rotate-180')} /></button>
        )}
        <div className="col-span-3 min-w-0 sm:col-span-1 sm:col-start-2 sm:row-start-2 sm:self-start">
          <div className="flex flex-wrap gap-1.5 text-[11.5px]">
            <button onClick={() => setDemoOpen(true)} className="flex min-h-9 items-center gap-1.5 rounded-lg bg-lime/10 px-3 py-1 text-[13px] font-medium sm:min-h-0 sm:gap-1 sm:rounded-md sm:px-2 sm:py-0.5 sm:text-[11.5px] text-lime transition hover:bg-lime/20"><Play className="h-3 w-3" />{hasDemo ? 'Demo' : 'How to'}</button>
            {session && weighted && (
              <button onClick={() => setCalcOpen(true)} className="flex min-h-9 items-center gap-1.5 rounded-lg bg-white/[0.05] px-3 py-1 text-[13px] font-medium text-fg-muted transition hover:bg-white/10 hover:text-fg sm:min-h-0 sm:gap-1 sm:rounded-md sm:px-2 sm:py-0.5 sm:text-[11.5px]"><Calculator className="h-3 w-3" />Warm-up</button>
            )}
            {onNote && (
              <button onClick={() => setNoting(v => !v)} aria-expanded={noting} className={clsx('flex min-h-9 items-center gap-1.5 rounded-lg px-3 py-1 text-[13px] font-medium transition sm:min-h-0 sm:gap-1 sm:rounded-md sm:px-2 sm:py-0.5 sm:text-[11.5px]', e.note ? 'bg-lime/10 text-lime' : 'bg-white/[0.05] text-fg-muted hover:bg-white/10 hover:text-fg')}><NotebookPen className="h-3 w-3" />Note</button>
            )}
            {onSuperset && (
              <button onClick={onSuperset} aria-pressed={!!e.superset_next} className={clsx('flex min-h-9 items-center gap-1.5 rounded-lg px-3 py-1 text-[13px] font-medium transition sm:min-h-0 sm:gap-1 sm:rounded-md sm:px-2 sm:py-0.5 sm:text-[11.5px]', e.superset_next ? 'bg-sky/15 text-sky' : 'bg-white/[0.05] text-fg-muted hover:bg-white/10 hover:text-fg')}><Link2 className="h-3 w-3" />{e.superset_next ? 'Superset with next' : 'Superset'}</button>
            )}
            {onSwap && !(e.sets_done && e.sets_done > 0) && (
              <button onClick={onSwap} className="flex min-h-9 items-center gap-1.5 rounded-lg bg-white/[0.05] px-3 py-1 text-[13px] font-medium sm:min-h-0 sm:gap-1 sm:rounded-md sm:px-2 sm:py-0.5 sm:text-[11.5px] text-fg-muted transition hover:bg-white/10 hover:text-fg"><ArrowLeftRight className="h-3 w-3" />Swap</button>
            )}
          </div>
          {e.swapped_from && <p className="mt-1.5 text-[11.5px] text-fg-dim">Instead of {e.swapped_from}</p>}
          {session && prevNote && !noting && <p className="mt-1.5 text-[12px] text-fg-muted"><span className="text-fg-dim">Last time's note:</span> {prevNote}</p>}
          {session && e.note && !noting && <p className="mt-1 text-[12px] text-fg"><span className="text-fg-dim">Note:</span> {e.note}</p>}
        </div>
      </div>
      {noting && onNote && (
        <div className="border-t border-line-soft px-3 pb-3 pt-3 sm:px-4">
          <label htmlFor={`note-${index}`} className="mb-1 block text-[12px] text-fg-dim">Note for next time (seat height, grip, how it felt)</label>
          <textarea id={`note-${index}`} rows={2} maxLength={300} defaultValue={e.note ?? ''} onBlur={ev => onNote(ev.target.value.trim())}
            className="w-full rounded-xl border border-line bg-ink-900 px-3 py-2 text-base text-fg placeholder:text-fg-dim focus:border-lime/60 focus:outline-none sm:text-sm" placeholder={prevNote || 'e.g. Seat at 4, narrow grip'} />
          <Button size="sm" variant="secondary" className="mt-2" onClick={() => setNoting(false)}>Done</Button>
        </div>
      )}
      {session && onLog && (
        <div className="border-t border-line-soft px-3 pb-2 pt-3 sm:px-4">
          {e.target && (() => { const tt = targetText(e.target, units); return (
            <p className="mb-3 flex items-start gap-2 text-[13px] leading-snug"><TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-lime" aria-hidden />
              <span><span className="font-semibold text-lime">{tt.head}</span> <span className="text-fg-muted">{tt.why}</span></span></p>
          ) })()}
          <SetTable e={e} prev={prev} units={units} onChange={onLog} rpe={rpe} />
        </div>
      )}
      {open && !session && (
        <div className="border-t border-line-soft px-4 py-3 text-[13px] leading-relaxed text-fg-muted">
          {e.instructions}
          <p className="mt-1 text-[11px] text-fg-dim">Equipment: {e.equipment.map(cap).join(', ')}</p>
        </div>
      )}
      <ExerciseDemoModal open={demoOpen} onClose={() => setDemoOpen(false)} exerciseId={e.exercise_id} name={e.name} tip={e.instructions} sets={e.sets} reps={e.reps} />
      {calcOpen && <PlateCalculator open onClose={() => setCalcOpen(false)} name={e.name} gear={gearOf(e.equipment)} unit={units === 'imperial' ? 'lb' : 'kg'} start={startKg == null ? null : liftShow(startKg, units)} />}
    </div>
  )
}


/** Hevy-style set table: last time's numbers on the left, today's kg and reps, one tap to tick a set. */
const KIND_NEXT: Record<string, SetKind | undefined> = { normal: 'warmup', warmup: 'drop', drop: 'failure', failure: undefined }
const KIND_TEXT: Record<string, string> = { normal: 'normal set', warmup: 'warm-up set', drop: 'drop set', failure: 'set to failure' }
const KIND_LETTER: Record<string, string> = { warmup: 'W', drop: 'D', failure: 'F' }

function SetTable({ e, prev, units, onChange, rpe }: { e: Exercise; prev?: SetEntry[]; units: Units; onChange: (log: SetEntry[], tickedNow: boolean) => void; rpe?: boolean }) {
  const [ask, setAsk] = useState<number | null>(null)  // set just ticked: offer the effort buttons under it
  const timed = /sec/i.test(e.reps)
  const bodyweight = e.equipment.length > 0 && e.equipment.every(q => q === 'bodyweight')
  const log: SetEntry[] = Array.from({ length: e.sets }, (_, i) => e.set_log?.[i] ?? { kg: null, reps: null, done: false })
  const set = (i: number, patch: Partial<SetEntry>, ticked = false) => onChange(log.map((s, j) => (j === i ? { ...s, ...patch } : s)), ticked)
  const tick = (i: number) => {
    const s = log[i]
    if (s.done) { if (ask === i) setAsk(null); return set(i, { done: false }) }
    if (rpe) setAsk(i)
    // Ticking an empty set uses the placeholder values, like a paper log: last time's numbers, else the planned reps.
    const p = prev?.[i] ?? prev?.[prev.length - 1]
    const t = e.target
    // Empty boxes take today's target first, then last time's numbers, then the previous set.
    set(i, { done: true, kg: s.kg ?? (bodyweight ? null : t?.kg ?? p?.kg ?? (i > 0 ? log[i - 1].kg : null)), reps: s.reps ?? t?.reps ?? p?.reps ?? (i > 0 ? log[i - 1].reps : null) ?? firstReps(e.reps) }, true)
  }
  return (
    <table className="w-full max-w-2xl text-[14px]">
      <thead><tr className="text-left text-[12px] text-fg-dim"><th className="w-9 pb-1.5 pr-1 font-medium sm:w-10">Set</th><th className="pb-1.5 font-medium">Last time</th>{!bodyweight && <th className="w-[26%] pb-1.5 font-medium sm:w-28">{weightUnit(units)}</th>}<th className="w-[22%] pb-1.5 font-medium sm:w-24">{timed ? 'Sec' : 'Reps'}</th><th className="w-12 pb-1.5 sm:w-11" /></tr></thead>
      <tbody>
        {log.map((s, i) => {
          const p = prev?.[i]
          return (
            <Fragment key={i}>
            <tr className={clsx('transition-colors', s.done && 'bg-lime/[0.06]')}>
              <td className="py-1 pl-0.5">
                <button type="button" onClick={() => set(i, { kind: KIND_NEXT[s.kind ?? 'normal'] })} aria-label={`Set ${i + 1}: ${KIND_TEXT[s.kind ?? 'normal']}. Tap to change the set type`}
                  className={clsx('flex h-11 min-w-8 flex-col items-center justify-center rounded-lg tabular-nums sm:h-9', s.kind === 'warmup' ? 'text-amber' : s.kind === 'drop' ? 'text-sky' : s.kind === 'failure' ? 'text-coral' : 'text-fg-muted')}>
                  <span className="text-[14px] font-semibold leading-none">{s.kind ? KIND_LETTER[s.kind] : i + 1}</span>
                  {s.rpe != null && <span className="mt-0.5 text-[10px] leading-none text-fg-dim">@{s.rpe}</span>}
                </button>
              </td>
              <td className="whitespace-nowrap py-1 pr-1 text-[13px] tabular-nums text-fg-dim sm:text-[14px]">{p && (p.kg != null || p.reps != null) ? fmtLiftSet(p.kg, p.reps, units, timed) : '–'}</td>
              {!bodyweight && <td className="py-1 pr-2"><NumCell decimal label={`Set ${i + 1} weight in ${weightUnit(units)}`} value={s.kg == null ? null : liftShow(s.kg, units)}
                placeholder={e.target?.kg != null ? String(liftShow(e.target.kg, units)) : p?.kg != null ? String(liftShow(p.kg, units)) : ''} onValue={v => set(i, { kg: v == null ? null : liftToKg(v, units) })} /></td>}
              <td className="py-1 pr-2"><NumCell label={`Set ${i + 1} ${timed ? 'seconds' : 'reps'}`} value={s.reps} placeholder={String(e.target?.reps ?? p?.reps ?? firstReps(e.reps) ?? '')}
                onValue={v => set(i, { reps: v == null ? null : Math.round(v) })} /></td>
              <td className="py-1 text-right"><button onClick={() => tick(i)} aria-pressed={s.done} aria-label={s.done ? `Untick set ${i + 1}` : `Tick set ${i + 1}`}
                className={clsx('inline-flex h-11 w-11 items-center justify-center rounded-lg border transition sm:h-9 sm:w-9', s.done ? 'border-lime bg-lime text-ink-950' : 'border-line text-fg-dim hover:border-lime/60 hover:text-lime')}><Check className="h-4 w-4" /></button></td>
            </tr>
            {rpe && ask === i && s.done && (
              <tr><td colSpan={5} className="pb-2 pt-1">
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={`How hard was set ${i + 1}?`}>
                  <span className="mr-1 text-[12px] text-fg-dim">How hard?</span>
                  {[6, 7, 8, 9, 10].map(v => (
                    <button key={v} type="button" onClick={() => { set(i, { rpe: v }); setAsk(null) }} aria-pressed={s.rpe === v}
                      className={clsx('h-10 min-w-10 rounded-lg border px-2 text-[13px] font-medium tabular-nums transition sm:h-8 sm:min-w-8', s.rpe === v ? 'border-lime bg-lime text-ink-950' : 'border-line text-fg-muted hover:border-lime/60')}>{v}</button>
                  ))}
                  <span className="ml-1 text-[11px] text-fg-dim">10 = nothing left</span>
                </div>
              </td></tr>
            )}
            </Fragment>
          )
        })}
      </tbody>
    </table>
  )
}

function RestTimer({ seconds, onDone }: { seconds: number; onDone: () => void }) {
  // Counted against the clock, not by ticks: phones slow timers down when you switch apps or the
  // screen dims, and the rest should still end on time. One state object, always updated from its
  // latest value, so quick taps (resume then +15s) can't act on a stale copy.
  type T = { endAt: number; pausedLeft: number | null }
  const [t, setT] = useState<T>(() => ({ endAt: Date.now() + seconds * 1000, pausedLeft: null }))
  const [now, setNow] = useState(Date.now())
  useEffect(() => { setT({ endAt: Date.now() + seconds * 1000, pausedLeft: null }) }, [seconds])
  const left = t.pausedLeft ?? Math.max(0, Math.ceil((t.endAt - now) / 1000))
  useEffect(() => {
    if (t.pausedLeft != null) return
    if (left <= 0) { navigator.vibrate?.([180, 90, 180]); onDone(); return }
    const id = setTimeout(() => setNow(Date.now()), 250); return () => clearTimeout(id)
  }, [now, left, t.pausedLeft, onDone])
  useEffect(() => { const v = () => setNow(Date.now()); document.addEventListener('visibilitychange', v); return () => document.removeEventListener('visibilitychange', v) }, [])
  const togglePause = () => {
    const at = Date.now(); setNow(at)
    setT(s => s.pausedLeft == null ? { ...s, pausedLeft: Math.max(0, Math.ceil((s.endAt - at) / 1000)) } : { endAt: at + s.pausedLeft * 1000, pausedLeft: null })
  }
  const add = () => setT(s => s.pausedLeft != null ? { ...s, pausedLeft: s.pausedLeft + 15 } : { ...s, endAt: s.endAt + 15000 })
  const pausedLeft = t.pausedLeft
  const btn = 'flex h-11 min-w-11 items-center justify-center rounded-xl text-fg-muted transition hover:bg-white/5 hover:text-fg sm:h-9 sm:min-w-9'
  return (
    <div className="sticky top-[calc(var(--app-header,4rem)+0.5rem)] z-20 flex animate-pop items-center gap-2 rounded-2xl border border-lime/40 bg-ink-850/95 p-3 backdrop-blur sm:gap-4 sm:p-4" role="timer" aria-label={`Rest, ${left} seconds left`}>
      <Ring value={left} max={seconds} size={56} stroke={5}><span className="score text-[24px]">{left}</span></Ring>
      <div className="min-w-0 flex-1"><p className="font-semibold">{pausedLeft != null ? 'Paused' : 'Rest'}</p><p className="hidden text-xs text-fg-muted sm:block">Breathe, sip water, set up for the next set.</p></div>
      <button onClick={togglePause} className={btn} aria-label={pausedLeft != null ? 'Resume rest' : 'Pause rest'}>{pausedLeft != null ? <Play className="h-5 w-5 sm:h-4 sm:w-4" /> : <Pause className="h-5 w-5 sm:h-4 sm:w-4" />}</button>
      <button onClick={add} className={clsx(btn, 'px-2.5 text-sm font-medium sm:text-xs')} aria-label="Add 15 seconds">+15s</button>
      <button onClick={onDone} className={btn} aria-label="Skip rest"><X className="h-5 w-5 sm:h-4 sm:w-4" /></button>
    </div>
  )
}

function ActiveSession({ s, onChange, onFinish, onAbandon, onSwap, units }: { s: WorkoutSession; onChange: (ex: Exercise[]) => void; onFinish: () => void; onAbandon: () => void; onSwap: (index: number, exerciseId: string) => Promise<void>; units: Units }) {
  const [swapping, setSwapping] = useState<number | null>(null)
  const [now, setNow] = useState(Date.now())
  const [rest, setRest] = useState<number | null>(null)
  const [prev, setPrev] = useState<Record<string, SetEntry[]>>({})
  const [prevNotes, setPrevNotes] = useState<Record<string, string>>({})
  const [next, setNext] = useState<string | null>(null)  // "Superset: now do X"
  const [rpe, setRpe] = useState(() => { try { return localStorage.getItem('fitai.rpe') === '1' } catch { return false } })
  const toggleRpe = (v: boolean) => { setRpe(v); try { localStorage.setItem('fitai.rpe', v ? '1' : '0') } catch { /* private mode */ } }
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  // Keep the phone screen on while training, so it doesn't lock between sets. Re-acquired after switching apps.
  useEffect(() => {
    type Lock = { release: () => Promise<void> }
    const wl = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<Lock> } }).wakeLock
    if (!wl) return
    let lock: Lock | null = null
    const get = () => { if (document.visibilityState === 'visible') wl.request('screen').then(l => { lock = l }).catch(() => undefined) }
    get(); document.addEventListener('visibilitychange', get)
    return () => { document.removeEventListener('visibilitychange', get); lock?.release().catch(() => undefined) }
  }, [])
  // "Last time" column: the most recent finished workout that logged each exercise.
  useEffect(() => {
    workoutApi.history().then(list => {
      const m: Record<string, SetEntry[]> = {}
      const notes: Record<string, string> = {}
      for (const w of list) for (const x of w.exercises) {
        const logged = (x.set_log ?? []).filter(st => st.done && (st.kg != null || st.reps != null) && st.kind !== 'warmup')
        if (logged.length && !m[x.exercise_id]) m[x.exercise_id] = logged
        if (x.note && !notes[x.exercise_id]) notes[x.exercise_id] = x.note
      }
      setPrev(m); setPrevNotes(notes)
    }).catch(() => undefined)
  }, [])
  const elapsed = Math.max(0, Math.floor((now - new Date(s.started_at).getTime()) / 1000))
  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0'), ss = String(elapsed % 60).padStart(2, '0')
  const done = s.exercises.filter(e => e.completed).length
  const update = (i: number, patch: Partial<Exercise>) => onChange(s.exercises.map((e, j) => (j === i ? { ...e, ...patch } : e)))
  return (
    <Card className="border-lime/30">
      <div className="flex flex-wrap items-center gap-4 border-b border-line-soft p-5">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-lime text-ink-950"><Dumbbell className="h-6 w-6" /></div>
        <div className="flex-1"><Badge tone="lime">In progress</Badge><h2 className="mt-2 font-display text-[30px] font-extrabold uppercase leading-none">{s.name}</h2></div>
        <div className="text-right"><p className="score text-[48px]">{mm}:{ss}</p><p className="text-xs text-fg-dim">{done} of {s.exercises.length} exercises</p></div>
      </div>
      <div className="space-y-3 p-4 sm:p-5">
        <Bar value={done} max={s.exercises.length} height="h-2" />
        {s.exercises.some(e => e.deload) && (
          <Notice tone="info" icon={<Info className="h-4 w-4" />}><span className="font-medium text-fg">Deload week.</span> About half your usual sets at the same weights. Finish feeling fresh; next week you pick up where you left off.</Notice>
        )}
        <div className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] px-3 py-1">
          <span className="text-[13px] text-fg-muted">Rate how hard each set felt (RPE)</span>
          <Switch checked={rpe} onChange={toggleRpe} label="Rate effort for each set" />
        </div>
        {rest !== null && <RestTimer seconds={rest} onDone={() => setRest(null)} />}
        {next && rest === null && (
          <div className="sticky top-[calc(var(--app-header,4rem)+0.5rem)] z-20 flex animate-pop items-center gap-3 rounded-2xl border border-sky/40 bg-ink-850/95 p-3 backdrop-blur">
            <Link2 className="h-5 w-5 shrink-0 text-sky" /><p className="min-w-0 flex-1 text-sm"><span className="text-fg-muted">Superset, no rest:</span> <b>{next}</b></p>
            <button onClick={() => setNext(null)} aria-label="Hide" className="flex h-11 w-11 items-center justify-center rounded-xl text-fg-muted hover:text-fg sm:h-9 sm:w-9"><X className="h-4 w-4" /></button>
          </div>
        )}
        {s.exercises.map((e, i) => (
          <ExerciseRow key={`${i}-${e.exercise_id}`} e={e} index={i} session units={units} rpe={rpe}
            prev={prev[e.exercise_id]} onSwap={() => setSwapping(i)} prevNote={prevNotes[e.exercise_id]}
            onNote={note => update(i, { note: note || undefined })}
            onSuperset={i < s.exercises.length - 1 ? () => update(i, { superset_next: !e.superset_next }) : undefined}
            linkedFromPrev={!!s.exercises[i - 1]?.superset_next}
            onToggle={() => {
              const all = !e.completed
              const log = Array.from({ length: e.sets }, (_, k) => ({ ...(e.set_log?.[k] ?? { kg: null, reps: null }), done: all }))
              update(i, { completed: all, sets_done: all ? e.sets : 0, set_log: log })
            }}
            onLog={(log, ticked) => {
              const n = log.filter(x => x.done).length
              update(i, { set_log: log, sets_done: n, completed: n >= e.sets })
              if (!ticked) return
              // Supersets: go straight to the next exercise in the group; rest only after the last one.
              const partner = e.superset_next ? s.exercises[i + 1] : undefined
              if (partner && !partner.completed) {
                setRest(null); setNext(partner.name)
                document.getElementById(`ex-${i + 1}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                return
              }
              let head = i
              while (head > 0 && s.exercises[head - 1]?.superset_next) head--
              const groupLeft = head < i && s.exercises.slice(head, i).some(x => !x.completed)
              setNext(null)
              if (n < e.sets || groupLeft) {
                setRest(e.rest_seconds)
                if (groupLeft) document.getElementById(`ex-${head}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }
            }} />
        ))}
        <div className="flex flex-wrap justify-between gap-2 pt-2">
          <Button variant="ghost" onClick={onAbandon} icon={<X className="h-4 w-4" />}>Discard</Button>
          <Button size="lg" onClick={onFinish} icon={<Flag className="h-4 w-4" />}>Finish workout</Button>
        </div>
        <p className="text-center text-[11px] text-fg-dim">Stop if you feel sharp pain, dizziness or chest discomfort. Quality reps beat more reps.</p>
      </div>
      {swapping !== null && s.exercises[swapping] && (
        <SwapExercise open sessionId={s.id} index={swapping} name={s.exercises[swapping].name} onClose={() => setSwapping(null)}
          onSwap={async id => { await onSwap(swapping, id); setSwapping(null) }} />
      )}
    </Card>
  )
}

export default function WorkoutPlanner() {
  const { profile, units } = useAuth()
  const toast = useToast()
  const loc = useLocation() as { state?: { start?: { plan_id: number; day_index: number } } }
  const navigate = useNavigate()
  const [tab, setTab] = useState<'plan' | 'routines' | 'generate' | 'history'>('plan')
  const active = useAsync(() => workoutApi.active(), [])
  const sessionQ = useAsync(() => workoutApi.activeSession(), [])
  const [plan, setPlan] = useState<WorkoutPlan | null>(null)
  const [dayIdx, setDayIdx] = useState(0)
  const [session, setSession] = useState<WorkoutSession | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [confetti, setConfetti] = useState(0)
  const [summary, setSummary] = useState<WorkoutSession | null>(null)
  const [newPRs, setNewPRs] = useState<{ name: string; label: string }[]>([])
  const [history, setHistory] = useState<{ sessions: WorkoutSession[]; stats: any; plans: WorkoutPlan[] } | null>(null)
  const saveTimer = useRef<ReturnType<typeof setTimeout>>()
  const [form, setForm] = useState({ split: 'auto', goal: profile?.goal ?? 'general_fitness', experience: profile?.experience ?? 'beginner', trainingDays: DEFAULT_DAYS[Math.max(1, Math.min(6, profile?.workout_days_per_week ?? 3))], duration: profile?.workout_minutes ?? 45, equipment: profile?.equipment ?? ['bodyweight'], muscles: [] as string[], recovery: 'standard', useAi: true })

  useEffect(() => { if (active.data !== undefined) setPlan(active.data); if (active.data === null && !active.loading) setTab('generate') }, [active.data, active.loading])
  useEffect(() => { if (sessionQ.data) setSession(sessionQ.data) }, [sessionQ.data])
  useEffect(() => {
    const st = loc.state?.start
    if (st && !sessionQ.loading && !sessionQ.data) { navigate('.', { replace: true, state: null }); start(st.plan_id, st.day_index) }
  }, [loc.state, sessionQ.loading]) // eslint-disable-line react-hooks/exhaustive-deps
  // Open on today's workout; on a rest day, open on the next workout coming up.
  useEffect(() => {
    if (!plan) return
    setDayIdx(nextWorkoutIndex(plan))
  }, [plan?.id, plan?.days.map(d => d.weekday).join()]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (tab !== 'history') return
    Promise.all([workoutApi.history(), workoutApi.stats(), workoutApi.plans()]).then(([sessions, stats, plans]) => setHistory({ sessions, stats, plans })).catch(e => toast('error', 'Could not load history', e.message))
  }, [tab, toast])
  const [savingRoutine, setSavingRoutine] = useState<number | null>(null)
  /** Save a finished workout as one of your routines. */
  const saveAsRoutine = async (s: WorkoutSession) => {
    setSavingRoutine(s.id)
    try { const r = await routineApi.fromSession(s.id, s.name); toast('success', 'Saved as a routine', `"${r.name}" is in Routines.`) }
    catch (e) { toast('error', 'Could not save', (e as Error).message) } finally { setSavingRoutine(null) }
  }

  const generate = async () => {
    setBusy('gen')
    try {
      const p = await workoutApi.generate({ split: form.split, goal: form.goal, experience: form.experience, training_days: form.trainingDays, duration_minutes: form.duration, equipment: form.equipment, target_muscles: form.muscles, recovery: form.recovery, use_ai: form.useAi })
      setPlan(p); setTab('plan'); toast('success', 'Workout plan ready', p.notice || undefined)
    } catch (e) { toast('error', 'Generation failed', (e as Error).message) } finally { setBusy(null) }
  }
  const startRoutine = async (r: Routine) => {
    setBusy('start')
    try { setSession(await workoutApi.startRoutine(r.id)); setTab('plan'); window.scrollTo({ top: 0, behavior: 'smooth' }) } catch (e) { toast('error', 'Could not start', (e as Error).message) } finally { setBusy(null) }
  }
  const start = async (planId: number | null, day: number) => {
    setBusy('start')
    try { setSession(await workoutApi.start(planId, day)); window.scrollTo({ top: 0, behavior: 'smooth' }) } catch (e) { toast('error', 'Could not start', (e as Error).message) } finally { setBusy(null) }
  }
  const changeSession = (ex: Exercise[]) => {
    if (!session) return
    const next = { ...session, exercises: ex }
    setSession(next)
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => workoutApi.updateSession(session.id, { exercises: ex }).catch(() => undefined), 600)
  }
  /** Swap one exercise. Any set changes still waiting to be saved go first, so they can't overwrite the swap. */
  const swapExercise = async (index: number, exerciseId: string) => {
    if (!session) return
    clearTimeout(saveTimer.current)
    try {
      await workoutApi.updateSession(session.id, { exercises: session.exercises })
      const next = await workoutApi.swap(session.id, index, exerciseId)
      setSession(next)
      toast('success', 'Exercise swapped', next.exercises[index]?.name)
    } catch (e) { toast('error', 'Could not swap', (e as Error).message) }
  }
  const finish = async () => {
    if (!session) return
    clearTimeout(saveTimer.current)
    setBusy('finish')
    try {
      const r = await workoutApi.updateSession(session.id, { exercises: session.exercises, status: 'completed' })
      setSession(null); setSummary(r); setConfetti(Date.now()); setNewPRs([])
      // Records set in this workout: lifts whose newest point is today's and beats every earlier one.
      const done = new Set(r.exercises.filter(x => (x.set_log ?? []).some(st => st.done)).map(x => x.exercise_id))
      workoutApi.lifts().then(ls => setNewPRs(ls.filter(l => done.has(l.exercise_id) && l.latest.pr).map(l => ({ name: l.name, label: fmtLiftSet(l.latest.kg, l.latest.reps, units, l.kind === 'timed') })))).catch(() => undefined)
      ;const earned = (r.new_achievements || []).map(c => ACH[c] ?? cap(c.replace(/_/g, ' ')))
      if (earned.length === 1) toast('achievement', `Achievement unlocked: ${earned[0]}`)
      else if (earned.length > 1) toast('achievement', `${earned.length} achievements unlocked`, earned.join(', '))
    } catch (e) { toast('error', 'Could not finish', (e as Error).message) } finally { setBusy(null) }
  }
  const abandon = async () => { if (!session) return; await workoutApi.updateSession(session.id, { status: 'abandoned' }).catch(() => undefined); setSession(null); toast('info', 'Workout discarded') }

  const day = plan?.days[dayIdx]
  const trainingDays = useMemo(() => new Map(plan?.days.map((d, i) => [d.weekday, i]) ?? []), [plan])
  const today = todayName()
  const restToday = !!plan && !trainingDays.has(today)
  const nextIdx = plan ? nextWorkoutIndex(plan) : 0
  const [editDays, setEditDays] = useState<string[] | null>(null)
  const saveDays = async () => {
    if (!plan || !editDays) return
    setBusy('days')
    try { const p = await workoutApi.setDays(plan.id, editDays); setPlan({ ...p, notice: plan.notice }); setEditDays(null); toast('success', 'Training days updated') }
    catch (e) { toast('error', 'Could not change days', (e as Error).message) } finally { setBusy(null) }
  }

  return (
    <div>
      <Celebration fire={confetti} />
      <PageHeader title="Workouts" subtitle={`Planned for ${GOAL_LABEL[profile?.goal ?? 'general_fitness'].toLowerCase()}, your experience and the equipment you have.`}
        actions={<Link to="/timer" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-ink-900 px-4 text-sm font-medium text-fg-muted transition hover:text-fg sm:min-h-10"><TimerIcon className="h-4 w-4" />Interval timer</Link>} />
      <div role="tablist" aria-label="Workout views" className="-mx-1 mb-6 flex gap-4 overflow-x-auto border-b border-line px-1 sm:gap-6">
        {(['plan', 'routines', 'generate', 'history'] as const).map(t => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={clsx('-mb-px flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 pb-3 pt-1 text-[14px] font-medium transition-colors sm:text-[15px]', tab === t ? 'border-lime text-fg' : 'border-transparent text-fg-muted hover:text-fg')}>
            <span className="hidden sm:block" aria-hidden>{t === 'plan' ? <CalendarDays className="h-4 w-4" /> : t === 'routines' ? <ListChecks className="h-4 w-4" /> : t === 'generate' ? <Sparkles className="h-4 w-4" /> : <History className="h-4 w-4" />}</span>
            {t === 'plan' ? 'My plan' : t === 'routines' ? 'Routines' : t === 'generate' ? 'New plan' : 'Progress'}
          </button>
        ))}
      </div>

      {session && <div className="mb-6"><ActiveSession s={session} onChange={changeSession} onFinish={finish} onAbandon={abandon} onSwap={swapExercise} units={units} /></div>}

      {tab === 'plan' && !session && (
        active.loading ? <div className="space-y-4"><Skeleton className="h-28" /><Skeleton className="h-96" /></div> :
          active.error ? <ErrorState message={active.error} onRetry={() => active.reload()} /> :
            !plan ? <EmptyState icon={<Dumbbell className="h-5 w-5" />} title="No workout plan yet" art="workout-hero" text="Generate a plan and it will appear here with your weekly schedule." action={<Button onClick={() => setTab('generate')}>Generate a plan</Button>} /> : (
              <div className="space-y-5">
                {plan.notice && <Notice tone={plan.notice.startsWith('Demo') ? 'demo' : 'warn'} icon={<Info className="h-4 w-4" />}>{plan.notice}</Notice>}
                <Card className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2"><h2 className="font-display text-[30px] font-extrabold uppercase leading-none">{planTitle(plan.title)}</h2>{plan.is_saved && <Badge tone="lime"><BookmarkCheck className="h-3 w-3" />Saved</Badge>}
                        <Badge tone={plan.generated_by.includes('llm') ? 'amber' : 'moss'}>{plan.generated_by.includes('llm') ? 'Engine + AI coach note' : 'Planned by FitAI'}</Badge></div>
                      <p className="mt-1 text-xs text-fg-dim">{GOAL_LABEL[plan.inputs.goal]}, {plan.inputs.experience}, {plan.inputs.duration_minutes}-minute sessions</p>
                    </div>
                    <div className="flex gap-2">{!plan.is_saved && <Button variant="secondary" size="sm" icon={<Bookmark className="h-3.5 w-3.5" />} loading={busy === 'save'} onClick={async () => { setBusy('save'); try { setPlan(await workoutApi.save(plan.id)); toast('success', 'Plan saved') } finally { setBusy(null) } }}>Save plan</Button>}
                      <Button size="sm" variant="ghost" icon={<CalendarDays className="h-3.5 w-3.5" />} onClick={() => setEditDays(editDays ? null : plan.days.map(d => d.weekday))}>Change days</Button>
                      <Button size="sm" variant="ghost" onClick={() => setTab('generate')}>New plan</Button></div>
                  </div>
                  <div className="mt-5 grid grid-cols-7 gap-1.5 sm:gap-2">
                    {WEEK.map(w => { const i = trainingDays.get(w); const isToday = today === w; return (
                      <button key={w} disabled={i === undefined} onClick={() => i !== undefined && setDayIdx(i)} aria-current={isToday ? 'date' : undefined}
                        className={clsx('flex flex-col items-center rounded-xl border px-1 py-2.5 transition sm:py-3', i === undefined ? clsx('bg-transparent text-fg-dim', isToday ? 'border-dashed border-lime/50' : 'border-line-soft') : i === dayIdx ? 'border-lime bg-lime/10 text-fg' : 'border-line bg-ink-900 text-fg-muted hover:border-line-strong')}>
                        <span className={clsx('text-[11px] font-semibold', isToday && 'text-lime')}>{isToday ? 'Today' : w}</span>
                        <span className="mt-1 hidden text-[10px] sm:block">{i === undefined ? 'Rest' : plan.days[i].name.split(' ')[0]}</span>
                        <span className={clsx('mt-1.5 h-1.5 w-1.5 rounded-full', i === undefined ? 'bg-line' : 'bg-lime')} />
                      </button>) })}
                  </div>
                  {editDays && (
                    <div className="mt-4 rounded-xl border border-line bg-ink-900/70 p-4">
                      <p className="text-sm font-medium">Which days do you train?</p>
                      <p className="mt-0.5 text-xs text-fg-dim">Pick {plan.days.length} {plan.days.length === 1 ? 'day' : 'days'}. Your workouts keep their order ({plan.days.map(d => d.name).join(', ')}); only the days change.</p>
                      <div className="mt-3 flex flex-wrap gap-1.5">{WEEK.map(w => <Chip key={w} active={editDays.includes(w)} onClick={() => setEditDays(toggleDay(editDays, w))}>{w}</Chip>)}</div>
                      <div className="mt-3 flex items-center gap-2">
                        <Button size="sm" onClick={saveDays} loading={busy === 'days'} disabled={editDays.length !== plan.days.length}>Save days</Button>
                        <Button size="sm" variant="ghost" onClick={() => setEditDays(null)}>Cancel</Button>
                        {editDays.length !== plan.days.length && <span className="text-xs text-fg-dim">{editDays.length}/{plan.days.length} selected</span>}
                      </div>
                    </div>
                  )}
                  {plan.coach_note && <div className="mt-5 flex gap-3 rounded-xl border border-line-soft bg-ink-900/70 p-4"><Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-lime" /><p className="text-[13.5px] leading-relaxed text-fg-muted">{plan.coach_note}</p></div>}
                </Card>
                <ProgramCard plan={plan} onChange={setPlan} />
                {restToday && (
                  <Notice tone="info" icon={<CalendarDays className="h-4 w-4" />}>
                    <span className="font-medium text-fg">Today ({today}) is a rest day.</span> Next workout: {plan.days[nextIdx].name} on {plan.days[nextIdx].weekday}. Rest helps your muscles recover; a short walk or stretching is fine.
                  </Notice>
                )}
                {day && (
                  <Card>
                    <CardHeader title={`${day.weekday === today ? 'Today' : day.weekday}: ${day.name}`} subtitle={`${day.exercises.length} exercises, about ${day.duration_minutes} min. ${day.focus.map(cap).join(', ')}`} icon={<Dumbbell className="h-4 w-4" />}
                      action={<Button onClick={() => start(plan.id, dayIdx)} loading={busy === 'start'} icon={<Play className="h-4 w-4" />}>Start workout</Button>} />
                    <div className="stagger space-y-3 p-5">
                      <Notice tone="info" icon={<Info className="h-4 w-4" />}>Warm up 5–8 minutes with easy cardio and 1–2 light ramp-up sets before your first exercise.</Notice>
                      {day.exercises.map((e, i) => <ExerciseRow key={e.exercise_id + i} e={e} index={i} />)}
                    </div>
                  </Card>
                )}
                {plan.recovery_note && <p className="text-center text-xs text-fg-dim">{plan.rest_days.length ? `Rest days: ${plan.rest_days.join(', ')}. ` : ''}{plan.recovery_note}</p>}
                <Card className="p-5"><CalendarRow plan={plan} /></Card>
              </div>
            ))}

      {tab === 'routines' && !session && <RoutinesTab onStart={startRoutine} busy={busy === 'start'} />}

      {tab === 'generate' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_360px]">
          <div>
            <p className="mb-3 text-sm font-medium text-fg-muted">Choose a training style</p>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {SPLITS.map(([v, t, d]) => (
                <button key={v} onClick={() => setForm({ ...form, split: v })} className={clsx('group relative h-40 overflow-hidden rounded-2xl border text-left transition', form.split === v ? 'border-lime ring-1 ring-lime' : 'border-line hover:border-line-strong')}>
                  <Photo name={`cat-${v === 'auto' ? 'full_body' : v}`} alt={t} className="absolute inset-0" overlay="strong" />
                  <div className="absolute inset-x-0 bottom-0 p-3.5"><p className="font-sans text-[15px] font-semibold">{t}</p><p className="text-xs text-fg-muted">{d}</p></div>
                  {form.split === v && <div className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-lime text-ink-950"><Check className="h-3.5 w-3.5" /></div>}
                </button>
              ))}
            </div>
            {form.split === 'custom' && (
              <Card className="mt-4 p-5"><Label>Target muscle groups</Label>
                <div className="flex flex-wrap gap-2">{MUSCLES.map(m => <Chip key={m} active={form.muscles.includes(m)} onClick={() => setForm({ ...form, muscles: form.muscles.includes(m) ? form.muscles.filter(x => x !== m) : [...form.muscles, m] })}>{cap(m)}</Chip>)}</div></Card>
            )}
          </div>
          <Card className="h-fit">
            <CardHeader title="Training inputs" subtitle="Prefilled from your profile" icon={<Sparkles className="h-4 w-4" />} />
            <div className="space-y-4 p-5">
              <div><Label htmlFor="goal">Fitness goal</Label><Select id="goal" value={form.goal} onChange={e => setForm({ ...form, goal: e.target.value as any })}>{Object.entries(GOAL_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></div>
              <div><Label>Experience</Label><Segmented size="sm" options={[['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced']] as const} value={form.experience as any} onChange={v => setForm({ ...form, experience: v })} /></div>
              <div><Label>Training days</Label><div className="flex flex-wrap gap-1.5">{WEEK.map(w => <Chip key={w} active={form.trainingDays.includes(w)} onClick={() => setForm({ ...form, trainingDays: toggleDay(form.trainingDays, w) })}>{w}</Chip>)}</div>
                <p className="mt-1.5 text-[11px] text-fg-dim">{form.trainingDays.length === 0 ? 'Pick at least 1 day.' : form.trainingDays.length > 6 ? 'Pick at most 6 days; keep 1 day for rest.' : `${form.trainingDays.length} ${form.trainingDays.length === 1 ? 'day' : 'days'} a week, rest on the others`}</p></div>
              <div><Label>Workout duration</Label><div className="flex flex-wrap gap-1.5">{[30, 45, 60, 75, 90].map(n => <Chip key={n} active={form.duration === n} onClick={() => setForm({ ...form, duration: n })}>{n} min</Chip>)}</div></div>
              <div><Label>Equipment</Label><div className="flex flex-wrap gap-1.5">{EQUIPMENT.map(([v, l]) => <Chip key={v} active={form.equipment.includes(v)} onClick={() => setForm({ ...form, equipment: form.equipment.includes(v) ? form.equipment.filter(x => x !== v) : [...form.equipment, v] })}>{l}</Chip>)}</div></div>
              <div><Label>Recovery preference</Label><Segmented size="sm" options={[['standard', 'Standard'], ['extra_rest', 'Extra rest'], ['active_recovery', 'Active']] as const} value={form.recovery as any} onChange={v => setForm({ ...form, recovery: v })} /></div>
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-line bg-ink-900 px-3.5 py-3"><span className="flex items-center gap-2 text-sm"><Sparkles className="h-4 w-4 text-lime" />AI coach notes</span><input type="checkbox" checked={form.useAi} onChange={e => setForm({ ...form, useAi: e.target.checked })} className="h-4 w-4 accent-lime" /></label>
              <Button full size="lg" onClick={generate} loading={busy === 'gen'} disabled={form.trainingDays.length < 1 || form.trainingDays.length > 6} icon={<Sparkles className="h-4 w-4" />}>Generate workout plan</Button>
              <p className="text-[11px] text-fg-dim">Sets, reps and exercise selection come from FitAI's deterministic programming engine; the AI adds coaching guidance.</p>
            </div>
          </Card>
        </div>
      )}

      {tab === 'history' && (
        !history ? <div className="space-y-4"><Skeleton className="h-64" /><Skeleton className="h-64" /></div> : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3 [&>*]:min-w-0">
            <div className="min-w-0 lg:col-span-3"><MuscleMap /></div>
            <div className="min-w-0 lg:col-span-3"><LiftProgress /></div>
            <div className="min-w-0 lg:col-span-2"><TrainingHistory /></div>
            <Card><CardHeader title="Saved & recent plans" icon={<Bookmark className="h-4 w-4" />} />
              <div className="space-y-2 p-5">
                {history.plans.slice(0, 6).map(p => (
                  <div key={p.id} className="flex items-center gap-2 rounded-xl border border-line bg-ink-900 px-3 py-2.5">
                    <button className="min-w-0 flex-1 text-left" onClick={() => { setPlan(p); setTab('plan') }}><p className="truncate text-sm">{planTitle(p.title)}</p><p className="text-[11px] text-fg-dim">{shortDate(p.created_at.slice(0, 10))}{p.is_saved ? ', saved' : ''}</p></button>
                    <button aria-label="Delete plan" onClick={async () => { await workoutApi.remove(p.id); setHistory(h => h && { ...h, plans: h.plans.filter(x => x.id !== p.id) }); if (plan?.id === p.id) active.reload() }} className="rounded p-1.5 text-fg-dim hover:text-coral"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                ))}
              </div></Card>
            <Card className="lg:col-span-3"><CardHeader title="Completed workouts" icon={<History className="h-4 w-4" />} action={<Button size="sm" variant="secondary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => start(null, 0)}>Quick workout</Button>} />
              <div className="divide-y divide-line-soft p-2">
                {history.sessions.length === 0 && <p className="p-4 text-sm text-fg-muted">No completed workouts yet.</p>}
                {history.sessions.map(s => (
                  <div key={s.id} className="flex items-center gap-4 px-3 py-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-lime/10 text-lime"><Check className="h-4 w-4" /></div>
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{s.name}</p><p className="text-xs text-fg-dim">{new Date(s.started_at).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}, {s.exercises.length ? `${s.exercises.filter(e => e.completed).length} of ${s.exercises.length} exercises` : 'Interval timer'}</p></div>
                    <span className="flex items-center gap-1 text-sm tabular-nums text-fg-muted"><Clock className="h-3.5 w-3.5" />{s.duration_minutes} min</span>
                    {s.exercises.length > 0 ? <button aria-label={`Save ${s.name} as a routine`} title="Save as a routine" disabled={savingRoutine === s.id} onClick={() => saveAsRoutine(s)} className="-mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-dim hover:bg-white/5 hover:text-lime disabled:opacity-40 sm:h-9 sm:w-9"><BookmarkPlus className="h-4 w-4" /></button> : <span className="w-11 shrink-0 sm:w-9" aria-hidden />}
                  </div>
                ))}
              </div></Card>
          </div>
        ))}

      <Modal open={!!summary} onClose={() => setSummary(null)} title="Workout complete">
        {summary && (
          <div className="text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-lime text-ink-950"><Trophy className="h-8 w-8" /></div>
            <h3 className="mt-4 font-display text-[40px] font-extrabold uppercase leading-none">Workout done</h3>
            <p className="mt-1 text-sm text-fg-muted">{summary.name}: {summary.duration_minutes} min, {summary.exercises.filter(e => e.completed).length} of {summary.exercises.length} exercises</p>
            {(() => { const vol = summary.exercises.reduce((t, e) => t + (e.set_log ?? []).filter(x => x.done).reduce((u, x) => u + (x.kg ?? 0) * (x.reps ?? 0), 0), 0); return vol > 0 ? <p className="mt-4"><span className="score text-[44px] text-lime">{Math.round(liftShow(vol, units)).toLocaleString()}</span><span className="ml-2 text-sm text-fg-muted">{weightUnit(units)} lifted in total</span></p> : null })()}
            {newPRs.length > 0 && (
              <div className="mx-auto mt-5 max-w-sm rounded-xl border border-lime/40 bg-lime/[0.06] p-4 text-left">
                <p className="flex items-center gap-2 text-sm font-semibold text-lime"><Trophy className="h-4 w-4" />{newPRs.length === 1 ? 'New personal record' : `${newPRs.length} new personal records`}</p>
                <ul className="mt-2 space-y-1 text-sm">{newPRs.map(p => <li key={p.name} className="flex justify-between gap-3"><span className="text-fg">{p.name}</span><span className="tabular-nums text-fg-muted">{p.label}</span></li>)}</ul>
              </div>
            )}
            <p className="mt-4 text-xs text-fg-dim">Refuel with protein and carbs within a few hours, and get good sleep tonight.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2"><Button variant="secondary" icon={<BookmarkPlus className="h-4 w-4" />} loading={savingRoutine === summary.id} onClick={() => saveAsRoutine(summary)}>Save as routine</Button><Button variant="secondary" icon={<TrendingUp className="h-4 w-4" />} onClick={() => { setSummary(null); setTab('history') }}>See progress</Button><Button onClick={() => setSummary(null)}>Done</Button></div>
          </div>
        )}
      </Modal>
    </div>
  )
}
