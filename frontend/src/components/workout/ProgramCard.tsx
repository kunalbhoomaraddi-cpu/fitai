import clsx from 'clsx'
import { CalendarRange, Flag } from 'lucide-react'
import { useState } from 'react'
import { Button, Card, Label, Segmented } from '../ui'
import { useToast } from '../../context/ToastContext'
import { workoutApi } from '../../services/fitai'
import type { Program, WorkoutPlan } from '../../types'
import { shortDate } from '../../utils/format'

type Weeks = 4 | 6 | 8
const LENGTHS = [[4, '4 weeks'], [6, '6 weeks'], [8, '8 weeks']] as const
const DELOAD_TEXT: Record<Weeks, string> = { 4: 'Week 4 is a deload.', 6: 'Week 6 is a deload.', 8: 'Weeks 4 and 8 are deloads.' }

/** One bar per week; deload weeks are hatched, done weeks filled. */
function WeekBar({ p }: { p: Program }) {
  return (
    <div className="mt-4 flex gap-1" aria-hidden>
      {p.schedule.map(w => {
        const past = p.status === 'finished' || (p.week != null && w.week < p.week)
        const now = p.week === w.week
        return (
          <div key={w.week} className="min-w-0 flex-1">
            <div className={clsx('h-2.5 rounded-full', w.phase === 'deload'
              ? clsx('bg-[repeating-linear-gradient(135deg,rgb(var(--sky)/0.7)_0_3px,transparent_3px_6px)] ring-1 ring-sky/50', now && 'ring-2 ring-sky')
              : past ? 'bg-lime' : now ? 'bg-lime/60 ring-2 ring-lime' : 'bg-white/[0.08]')} />
            <p className={clsx('mt-1 text-center text-[10.5px] tabular-nums', now ? 'font-semibold text-fg' : 'text-fg-dim')}>{w.phase === 'deload' ? 'D' : w.week}</p>
          </div>
        )
      })}
    </div>
  )
}

/** Run the plan as a 4, 6 or 8 week block with deload weeks: start it, see the week you're in, end it. */
export function ProgramCard({ plan, onChange }: { plan: WorkoutPlan; onChange: (p: WorkoutPlan) => void }) {
  const toast = useToast()
  const p = plan.program ?? null
  const [weeks, setWeeks] = useState<Weeks>(p?.weeks ?? 6)
  const [start, setStart] = useState<'today' | 'monday'>('today')
  const [busy, setBusy] = useState<string | null>(null)
  const go = async (key: string, fn: () => Promise<WorkoutPlan>, ok: string) => {
    setBusy(key)
    try { onChange(await fn()); toast('success', ok) } catch (e) { toast('error', 'Could not update the block', (e as Error).message) } finally { setBusy(null) }
  }
  const begin = (w: Weeks, s: 'today' | 'monday') => go('start', () => workoutApi.startBlock(plan.id, w, s), `${w}-week block started`)

  if (!p) return (
    <Card id="training-block" className="p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-lime/10 text-lime"><CalendarRange className="h-4 w-4" /></span>
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold">Run this plan as a training block</h3>
          <p className="mt-0.5 text-[13px] leading-relaxed text-fg-muted">A set number of weeks that build up, then a deload week with about half the sets so you recover and come back stronger.</p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div><Label>Length</Label><Segmented size="sm" options={LENGTHS} value={weeks} onChange={setWeeks} /><p className="mt-1.5 text-xs text-fg-dim">{DELOAD_TEXT[weeks]}</p></div>
        <div><Label>Start</Label><Segmented size="sm" options={[['today', 'Today'], ['monday', 'Next Monday']] as const} value={start} onChange={setStart} /></div>
      </div>
      <Button className="mt-4" onClick={() => begin(weeks, start)} loading={busy === 'start'} icon={<Flag className="h-4 w-4" />}>Start block</Button>
    </Card>
  )

  return (
    <Card id="training-block" className={clsx('p-5', p.deload && 'border-sky/40')}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-fg-dim">{p.weeks}-week block, {shortDate(p.start_on)} to {shortDate(p.end_on)}</p>
          <h3 className="mt-1 text-[19px] font-semibold leading-tight">
            {p.status === 'active' ? <>Week {p.week} of {p.weeks}: <span className={p.deload ? 'text-sky' : 'text-lime'}>{p.title}</span></>
              : p.status === 'upcoming' ? `Starts ${shortDate(p.start_on)}${p.starts_in === 1 ? ', tomorrow' : `, in ${p.starts_in} days`}`
                : 'Block finished'}
          </h3>
        </div>
        <Button size="sm" variant="ghost" onClick={() => go('stop', () => workoutApi.stopBlock(plan.id), p.status === 'finished' ? 'Block cleared' : 'Block ended')} loading={busy === 'stop'}>{p.status === 'finished' ? 'Clear' : 'End block'}</Button>
      </div>
      <WeekBar p={p} />
      {p.status === 'active' && <p className="mt-3 text-[13.5px] leading-relaxed text-fg-muted">{p.text}</p>}
      {p.status === 'active' && p.next_deload_on && <p className="mt-2 text-xs text-fg-dim">Next deload week starts {shortDate(p.next_deload_on)}.</p>}
      {p.status === 'upcoming' && <p className="mt-3 text-[13.5px] text-fg-muted">Keep training as normal until then. {DELOAD_TEXT[p.weeks]}</p>}
      {p.status === 'finished' && (
        <div className="mt-3">
          <p className="text-[13.5px] leading-relaxed text-fg-muted">Nice work. Start another block on the same plan, or make a new plan if you want different exercises.</p>
          <Button className="mt-3" onClick={() => begin(p.weeks, 'today')} loading={busy === 'start'} icon={<Flag className="h-4 w-4" />}>Start the next {p.weeks} weeks</Button>
        </div>
      )}
    </Card>
  )
}
