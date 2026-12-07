import clsx from 'clsx'
import { Crown, Flag, Plus, Trophy } from 'lucide-react'
import { useState } from 'react'
import { Badge, Button, Card, CardHeader, Input, Label, Modal, Segmented } from './ui'
import { useToast } from '../context/ToastContext'
import { buddyApi } from '../services/fitai'
import type { BuddyChallenge, ChallengeMetric, LeaderRow } from '../types'

const METRIC_TEXT: Record<ChallengeMetric, string> = { workouts: 'Workouts finished', sets: 'Sets done (warm-ups don\'t count)', minutes: 'Minutes trained' }
const day = (iso: string) => new Date(iso + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

/** This week, you and your buddies: workouts first, sets to break ties. */
export function Leaderboard({ rows }: { rows: LeaderRow[] }) {
  if (rows.length < 2) return null
  const top = Math.max(1, ...rows.map(r => r.workouts))
  return (
    <Card>
      <CardHeader title="This week" subtitle="Workouts since Monday, sets to break ties" icon={<Trophy className="h-4 w-4" />} />
      <ol className="space-y-2.5 px-5 pb-5">
        {rows.map(r => (
          <li key={r.id} className={clsx('rounded-xl px-3 py-2.5', r.you ? 'bg-lime/[0.07] ring-1 ring-lime/30' : 'bg-white/[0.02]')}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="flex items-center gap-2 text-sm font-medium"><span className="w-5 text-fg-dim tabular-nums">{r.rank}</span>{r.name}{r.rank === 1 && r.workouts > 0 && <Crown className="h-3.5 w-3.5 text-amber" aria-label="leading" />}</span>
              <span className="text-[13px] tabular-nums text-fg-muted"><b className="text-fg">{r.workouts}</b> {r.workouts === 1 ? 'workout' : 'workouts'}, {r.sets} sets</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[rgb(var(--tint)/0.06)]" aria-hidden><div className="h-full rounded-full bg-lime" style={{ width: `${(r.workouts / top) * 100}%` }} /></div>
          </li>
        ))}
      </ol>
    </Card>
  )
}

function ChallengeCard({ c, demo, onChanged }: { c: BuddyChallenge; demo: boolean; onChanged: () => void }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const top = Math.max(1, ...c.members.map(m => m.value ?? 0))
  const act = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true)
    try { await fn(); toast('success', done); onChanged() } catch (e) { toast('error', 'Something didn\'t work', (e as Error).message) } finally { setBusy(false); setConfirm(false) }
  }
  const when = c.status === 'upcoming' ? `Starts ${day(c.start_on)}` : c.status === 'active' ? `${c.days_left} ${c.days_left === 1 ? 'day' : 'days'} left, ends ${day(c.end_on)}` : `Ended ${day(c.end_on)}`
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="flex flex-wrap items-center gap-2 text-[16px] font-semibold">{c.title}
            <Badge tone={c.status === 'active' ? 'lime' : c.status === 'upcoming' ? 'sky' : 'neutral'}>{c.status === 'active' ? 'On now' : c.status === 'upcoming' ? 'Coming up' : 'Finished'}</Badge></h3>
          <p className="mt-0.5 text-[12.5px] text-fg-muted">{METRIC_TEXT[c.metric]}. {when}. Started by {c.creator === 'You' ? 'you' : c.creator}.</p>
        </div>
      </div>
      {c.status === 'finished' && c.winners.length > 0 && (
        <p className="mt-3 flex items-center gap-2 rounded-xl bg-amber/10 px-3 py-2 text-sm"><Trophy className="h-4 w-4 text-amber" />
          {c.winners.includes('You') ? (c.winners.length > 1 ? 'You tied for first!' : 'You won!') : `${c.winners.join(' and ')} won.`}</p>
      )}
      <ol className="mt-3 space-y-2">
        {c.members.map(m => (
          <li key={m.id}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className={clsx('flex items-center gap-2', m.you && 'font-semibold')}><span className="w-5 tabular-nums text-fg-dim">{m.rank ?? '–'}</span>{m.name}</span>
              <span className="tabular-nums text-fg-muted">{m.hidden ? 'Not sharing' : m.value == null ? 'Not started' : `${m.value.toLocaleString()} ${m.value === 1 ? c.unit.replace(/s$/, '') : c.unit}`}</span>
            </div>
            {m.value != null && <div className="ml-7 mt-1 h-1.5 overflow-hidden rounded-full bg-[rgb(var(--tint)/0.06)]" aria-hidden><div className={clsx('h-full rounded-full', m.you ? 'bg-lime' : 'bg-sky')} style={{ width: `${(m.value / top) * 100}%` }} /></div>}
          </li>
        ))}
      </ol>
      {!demo && c.status !== 'finished' && (
        <div className="mt-4 flex flex-wrap gap-2">
          {!c.joined && <Button size="sm" loading={busy} icon={<Flag className="h-3.5 w-3.5" />} onClick={() => act(() => buddyApi.joinChallenge(c.id), `You're in: ${c.title}`)}>Join challenge</Button>}
          {c.joined && (confirm
            ? <Button size="sm" variant="danger" loading={busy} onClick={() => act(() => buddyApi.leaveChallenge(c.id), c.is_creator ? 'Challenge ended' : 'You left the challenge')}>{c.is_creator ? 'End it for everyone?' : 'Leave?'}</Button>
            : <Button size="sm" variant="ghost" onClick={() => setConfirm(true)}>{c.is_creator ? 'End challenge' : 'Leave'}</Button>)}
        </div>
      )}
    </Card>
  )
}

function NewChallenge({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const toast = useToast()
  const [metric, setMetric] = useState<ChallengeMetric>('workouts')
  const [weeks, setWeeks] = useState<1 | 2 | 4>(1)
  const [start, setStart] = useState<'today' | 'monday'>('today')
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const go = async () => {
    setBusy(true)
    try { const c = await buddyApi.createChallenge({ metric, weeks, start, title: title.trim() || undefined }); toast('success', 'Challenge started', `Your buddies can join "${c.title}".`); onCreated(); onClose(); setTitle('') }
    catch (e) { toast('error', 'Could not start it', (e as Error).message) } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={onClose} title="New challenge" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={go} loading={busy}>Start challenge</Button></>}>
      <div className="space-y-4">
        <div><Label>Compete on</Label><Segmented size="sm" options={[['workouts', 'Workouts'], ['sets', 'Sets'], ['minutes', 'Minutes']] as const} value={metric} onChange={setMetric} />
          <p className="mt-1.5 text-[12px] text-fg-dim">{METRIC_TEXT[metric]}. Only workout numbers are compared, never food or weight.</p></div>
        <div><Label>How long</Label><Segmented size="sm" options={[[1, '1 week'], [2, '2 weeks'], [4, '4 weeks']] as const} value={weeks} onChange={setWeeks} /></div>
        <div><Label>Starting</Label><Segmented size="sm" options={[['today', 'Today'], ['monday', 'Next Monday']] as const} value={start} onChange={setStart} /></div>
        <div><Label htmlFor="ch-title" hint="Optional">Name</Label><Input id="ch-title" maxLength={60} value={title} onChange={e => setTitle(e.target.value)} placeholder={metric === 'workouts' ? 'Most workouts' : metric === 'sets' ? 'Most sets' : 'Most minutes trained'} /></div>
        <p className="text-[12.5px] text-fg-muted">All your buddies can see it and join. You can run up to 3 at once.</p>
      </div>
    </Modal>
  )
}

/** Challenges section on the Buddies page. */
export function BuddyChallenges({ challenges, demo, canCreate, onChanged }: { challenges: BuddyChallenge[]; demo: boolean; canCreate: boolean; onChanged: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <section aria-labelledby="challenges-h" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 id="challenges-h" className="font-sans text-lg font-semibold">Challenges</h2><p className="text-[13px] text-fg-muted">Friendly competitions with your buddies.</p></div>
        {!demo && canCreate && <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setOpen(true)}>New challenge</Button>}
      </div>
      {challenges.length === 0
        ? <p className="rounded-2xl border border-dashed border-line px-4 py-5 text-sm text-fg-muted">{canCreate ? 'No challenges yet. Start one: most workouts this week is a good first one.' : 'Add a buddy to start a challenge.'}</p>
        : <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{challenges.map(c => <ChallengeCard key={c.id} c={c} demo={demo} onChanged={onChanged} />)}</div>}
      <NewChallenge open={open} onClose={() => setOpen(false)} onCreated={onChanged} />
    </section>
  )
}
