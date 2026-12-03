import clsx from 'clsx'
import { Check, Pencil, Timer, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button, Card, CardHeader, IconButton, Label, Modal, Ring, Segmented, Skeleton, Switch } from './ui'
import { useToast } from '../context/ToastContext'
import { useAsync } from '../hooks/useAsync'
import { fastingApi } from '../services/fitai'
import type { Fast, FastingOverview } from '../types'

const GOALS = [[12, '12 h'], [14, '14 h'], [16, '16 h'], [18, '18 h'], [20, '20 h'], [23, '23 h']] as const
const EAT_WINDOW: Record<number, string> = {
  12: '12:12, a gentle start: fast 12 hours, eat within 12.', 14: '14:10: fast 14 hours, eat within 10.', 16: '16:8, the most common: fast 16 hours, eat within 8.',
  18: '18:6: fast 18 hours, eat within 6.', 20: '20:4: fast 20 hours, eat within 4.', 23: 'One meal a day: fast 23 hours, eat within 1.',
}

/** The current time, ticking every second while the screen is open. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t) }, [ms])
  return now
}

export function hm(hours: number) {
  const mins = Math.max(0, Math.floor(hours * 60))
  const h = Math.floor(mins / 60), m = mins % 60
  return h === 0 ? `${m} m` : m === 0 ? `${h} h` : `${h} h ${m} m`
}

/** 13.5 → "13:30" */
export function hhmm(hours: number) {
  const mins = Math.max(0, Math.floor(hours * 60))
  return `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}`
}

function clock(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

function dayLabel(iso: string, now = new Date()) {
  const d = new Date(iso)
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((start(now) - start(d)) / 86400000)
  return diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })
}

/** For <input type="datetime-local">: local time without a zone, and back to an ISO instant. */
function toLocalInput(iso: string | number) {
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
const fromLocalInput = (v: string) => new Date(v).toISOString()

export function elapsedHours(f: Fast, now: number) {
  return (now - new Date(f.started_at).getTime()) / 3600000
}

function ActiveFast({ f, onChange }: { f: Fast; onChange: (o: FastingOverview) => void }) {
  const toast = useToast()
  const now = useNow()
  const [editing, setEditing] = useState(false)
  const [startText, setStartText] = useState(toLocalInput(f.started_at))
  const [busy, setBusy] = useState(false)
  const h = elapsedHours(f, now)
  const reached = h >= f.target_hours
  const buzzed = useRef(reached)
  useEffect(() => { if (reached && !buzzed.current) { buzzed.current = true; navigator.vibrate?.([200, 100, 200]) } }, [reached])
  const call = async (fn: () => Promise<FastingOverview>, done?: string) => {
    setBusy(true)
    try { onChange(await fn()); if (done) toast('success', done) } catch (e) { toast('error', 'Not saved', (e as Error).message) } finally { setBusy(false) }
  }
  return (
    <div className="space-y-5">
      <div className="flex flex-col items-center gap-3">
        <Ring value={Math.min(h, f.target_hours)} max={f.target_hours} size={200} stroke={14} color={reached ? 'rgb(var(--moss))' : 'rgb(var(--lime))'}>
          <p className="score text-[46px] tabular-nums">{hhmm(h)}</p>
          <p className="text-xs text-fg-muted">of {f.target_hours} h</p>
        </Ring>
        <p className="text-center text-sm text-fg-muted" aria-live="polite">
          {reached ? <><b className="text-fg">Goal reached.</b> End your fast whenever you're ready.</>
            : <>Goal at <b className="text-fg">{clock(f.goal_at)}</b>{dayLabel(f.goal_at) !== 'Today' && ` ${dayLabel(f.goal_at).toLowerCase()}`}, {hm(f.target_hours - h)} to go</>}
        </p>
        <p className="text-xs text-fg-dim">Started {dayLabel(f.started_at).toLowerCase()} at {clock(f.started_at)}</p>
      </div>
      <Button full size="lg" loading={busy} onClick={() => call(() => fastingApi.end(), h < 5 / 60 ? 'Fast cancelled' : `Fast ended at ${hm(h)}`)}>End fast</Button>
      <div>
        <Label>Goal</Label>
        <Segmented size="sm" options={GOALS} value={f.target_hours as (typeof GOALS)[number][0]} onChange={v => call(() => fastingApi.edit(f.id, { target_hours: v }))} />
      </div>
      {editing ? (
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1"><Label htmlFor="fast-start">Started at</Label>
            <input id="fast-start" type="datetime-local" value={startText} max={toLocalInput(now)} onChange={e => setStartText(e.target.value)}
              className="h-12 w-full rounded-xl border border-line bg-ink-900 px-3 text-base text-fg sm:h-11 sm:text-sm" /></div>
          <Button loading={busy} onClick={() => call(() => fastingApi.edit(f.id, { started_at: fromLocalInput(startText) }), 'Start time changed').then(() => setEditing(false))}>Save</Button>
          <Button variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
        </div>
      ) : <Button variant="ghost" size="sm" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => setEditing(true)}>Change start time</Button>}
    </div>
  )
}

function StartFast({ onChange, lastGoal }: { onChange: (o: FastingOverview) => void; lastGoal: number }) {
  const toast = useToast()
  const [goal, setGoal] = useState<number>(lastGoal)
  const [earlier, setEarlier] = useState(false)
  const [startText, setStartText] = useState(toLocalInput(Date.now() - 2 * 3600000))
  const [busy, setBusy] = useState(false)
  const start = async () => {
    setBusy(true)
    try {
      const o = await fastingApi.start(goal, earlier ? fromLocalInput(startText) : undefined)
      onChange(o)
      const left = o.active ? goal - elapsedHours(o.active, Date.now()) : goal
      toast('success', 'Fast started', left <= 0 ? 'You\'ve already reached your goal.' : `${hm(left)} to go. Water, black coffee and plain tea are fine.`)
    }
    catch (e) { toast('error', 'Couldn\'t start', (e as Error).message) } finally { setBusy(false) }
  }
  return (
    <div className="space-y-4">
      <div>
        <Label>Goal</Label>
        <Segmented size="sm" options={GOALS} value={goal as (typeof GOALS)[number][0]} onChange={setGoal} />
        <p className="mt-2 text-sm text-fg-muted">{EAT_WINDOW[goal]}</p>
      </div>
      <div className="flex items-center justify-between gap-4 rounded-xl border border-line px-4 py-3">
        <span className="text-sm font-medium text-fg">I started earlier</span>
        <Switch checked={earlier} onChange={setEarlier} label="I started earlier" />
      </div>
      {earlier && (
        <div><Label htmlFor="fast-earlier">Last meal at</Label>
          <input id="fast-earlier" type="datetime-local" value={startText} max={toLocalInput(Date.now())} onChange={e => setStartText(e.target.value)}
            className="h-12 w-full rounded-xl border border-line bg-ink-900 px-3 text-base text-fg sm:h-11 sm:text-sm" /></div>
      )}
      <Button full size="lg" loading={busy} icon={<Timer className="h-4 w-4" />} onClick={start}>Start fasting</Button>
      <p className="text-xs leading-relaxed text-fg-dim">
        Fasting isn't for everyone. Skip it if you're pregnant or breastfeeding, take medicine for diabetes, or have had an eating disorder, and talk to a doctor if you're unsure.
        Stop if you feel faint or unwell.
      </p>
    </div>
  )
}

function History({ o, onChange }: { o: FastingOverview; onChange: (o: FastingOverview) => void }) {
  const toast = useToast()
  if (!o.history.length) return null
  const s = o.stats
  const remove = async (f: Fast) => {
    try { await fastingApi.remove(f.id); onChange(await fastingApi.overview()); toast('success', 'Fast deleted') } catch (e) { toast('error', 'Couldn\'t delete', (e as Error).message) }
  }
  return (
    <div className="border-t border-line-soft pt-4">
      <p className="text-[13px] font-medium text-fg-muted">Last 30 days</p>
      <p className="mt-1 text-sm text-fg">{s.fasts_30d} fast{s.fasts_30d === 1 ? '' : 's'}, {s.goals_met_30d} reached the goal. Average {hm(s.average_hours)}, longest {hm(s.longest_hours)}.</p>
      <ul className="mt-3 divide-y divide-line-soft">
        {o.history.slice(0, 10).map(f => (
          <li key={f.id} className="flex items-center gap-3 py-2">
            <span className={clsx('flex h-7 w-7 shrink-0 items-center justify-center rounded-full', f.goal_met ? 'bg-moss/15 text-moss' : 'bg-white/[0.05] text-fg-dim')}>
              {f.goal_met ? <Check className="h-4 w-4" /> : <Timer className="h-3.5 w-3.5" />}</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm text-fg">{hm(f.hours)} <span className="text-fg-dim">of {f.target_hours} h</span></p>
              <p className="text-xs text-fg-dim">{dayLabel(f.started_at)} {clock(f.started_at)} to {f.ended_at && `${dayLabel(f.ended_at) !== dayLabel(f.started_at) ? `${dayLabel(f.ended_at).toLowerCase()} ` : ''}${clock(f.ended_at)}`}</p>
            </div>
            <IconButton label={`Delete the fast from ${dayLabel(f.started_at).toLowerCase()}`} onClick={() => remove(f)}><Trash2 className="h-4 w-4" /></IconButton>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The fasting timer: start, watch, end, and look back. */
export function FastingSheet({ open, onClose, onChange }: { open: boolean; onClose: () => void; onChange?: () => void }) {
  const q = useAsync(() => fastingApi.overview(), [open])
  const o = q.data
  const set = (n: FastingOverview) => { q.setData(n); onChange?.() }
  return (
    <Modal open={open} onClose={onClose} title={<span className="flex items-center gap-2"><Timer className="h-4 w-4 text-lime" />Fasting</span>}>
      {!o ? <Skeleton className="h-72" /> : (
        <div className="space-y-5">
          {o.active ? <ActiveFast f={o.active} onChange={set} /> : <StartFast onChange={set} lastGoal={o.history[0]?.target_hours ?? 16} />}
          <History o={o} onChange={set} />
        </div>
      )}
    </Modal>
  )
}

/** Dashboard: only for people who fast (a fast now, or one in the last two days). */
export function FastingCard() {
  const q = useAsync(() => fastingApi.overview(), [])
  const [open, setOpen] = useState(false)
  const now = useNow(30000)
  const o = q.data
  if (!o) return null
  const recent = o.history[0]?.ended_at && now - new Date(o.history[0].ended_at).getTime() < 48 * 3600000
  if (!o.active && !recent) return null
  const a = o.active
  const h = a ? elapsedHours(a, now) : 0
  return (
    <>
      <Card>
        <CardHeader title="Fasting" icon={<Timer className="h-4 w-4" />}
          subtitle={a ? (h >= a.target_hours ? `Goal reached: ${hm(h)}` : `${hm(h)} of ${a.target_hours} h`) : `Last fast: ${hm(o.history[0].hours)}`}
          action={<Button size="sm" variant={a ? 'secondary' : 'primary'} onClick={() => setOpen(true)}>{a ? 'Open' : 'Start a fast'}</Button>} />
        {a && <div className="px-5 pb-5"><div className="h-2 overflow-hidden rounded-full bg-white/[0.06]"><div className="h-full rounded-full bg-lime transition-all" style={{ width: `${Math.min(100, (h / a.target_hours) * 100)}%` }} /></div></div>}
      </Card>
      <FastingSheet open={open} onClose={() => setOpen(false)} onChange={() => q.reload(true)} />
    </>
  )
}

/** Food log: a reminder while a fast is going, with a quick way to end it. */
export function FastingBanner({ onOpen, refreshKey }: { onOpen: () => void; refreshKey: number }) {
  const q = useAsync(() => fastingApi.overview(), [refreshKey])
  const now = useNow(30000)
  const a = q.data?.active
  if (!a) return null
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-lime/30 bg-lime/[0.06] px-4 py-3">
      <Timer className="h-4 w-4 shrink-0 text-lime" />
      <p className="min-w-0 flex-1 text-sm text-fg">You're fasting: {hm(elapsedHours(a, now))} of {a.target_hours} h. End your fast before you log a meal.</p>
      <Button size="sm" variant="secondary" onClick={onOpen}>Open timer</Button>
    </div>
  )
}
