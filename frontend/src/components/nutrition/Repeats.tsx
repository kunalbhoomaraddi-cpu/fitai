import clsx from 'clsx'
import { Pause, Play, Repeat, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button, Card, CardHeader, Chip } from '../ui'
import { useToast } from '../../context/ToastContext'
import { nutritionApi } from '../../services/fitai'
import type { FoodEntry, RepeatFood } from '../../types'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const ALL = [0, 1, 2, 3, 4, 5, 6]
const MEAL: Record<string, string> = { breakfast: 'breakfast', lunch: 'lunch', snack: 'snacks', dinner: 'dinner' }

export function DayPicker({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  const toggle = (d: number) => onChange(value.includes(d) ? value.filter(x => x !== d) : [...value, d].sort())
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Days">
      {DAYS.map((l, i) => <Chip key={l} active={value.includes(i)} onClick={() => toggle(i)}>{l}</Chip>)}
    </div>
  )
}

/** In the edit sheet: make this food repeat, or say that it already does. */
export function RepeatThis({ entry, repeating, onChanged }: { entry: FoodEntry; repeating: boolean; onChanged: () => void }) {
  const toast = useToast()
  const [days, setDays] = useState<number[]>(ALL)
  const [busy, setBusy] = useState(false)
  if (repeating) {
    return <p className="flex items-start gap-2 rounded-xl bg-lime/[0.06] px-3.5 py-3 text-[13px] text-fg-muted"><Repeat className="mt-0.5 h-4 w-4 shrink-0 text-lime" />This food logs itself on its repeat days. Change the days or stop it under <b className="font-medium text-fg">Repeat foods</b> on this page.</p>
  }
  const go = async () => {
    setBusy(true)
    try {
      const r = await nutritionApi.addRepeat(entry.id, days)
      toast('success', `${r.name} will repeat`, `${r.days_text}, at ${MEAL[r.meal] ?? r.meal}.`); onChanged()
    } catch (e) { toast('error', 'Could not repeat', (e as Error).message) } finally { setBusy(false) }
  }
  return (
    <div className="rounded-2xl border border-line bg-ink-900/60 p-4">
      <p className="flex items-center gap-2 text-sm font-medium"><Repeat className="h-4 w-4 text-lime" />Eat this regularly?</p>
      <p className="mt-1 text-[12.5px] text-fg-dim">FitAI can log it for you on these days, with this amount. You can still edit or delete any day's entry.</p>
      <div className="mt-3"><DayPicker value={days} onChange={setDays} /></div>
      <Button size="sm" variant="secondary" className="mt-3" icon={<Repeat className="h-3.5 w-3.5" />} loading={busy} disabled={days.length === 0} onClick={go}>
        {days.length === 7 ? 'Repeat every day' : 'Repeat on these days'}
      </Button>
    </div>
  )
}

/** The list of repeat foods, with pause, change days and stop. Hidden when there are none. */
export function RepeatFoods({ refreshKey, onChanged }: { refreshKey: number; onChanged: () => void }) {
  const toast = useToast()
  const [list, setList] = useState<RepeatFood[] | null>(null)
  const [editing, setEditing] = useState<number | null>(null)
  const [days, setDays] = useState<number[]>([])
  const [confirm, setConfirm] = useState<number | null>(null)
  useEffect(() => { nutritionApi.repeats().then(setList).catch(() => setList([])) }, [refreshKey])
  if (!list || list.length === 0) return null
  const put = (r: RepeatFood) => setList(l => (l ?? []).map(x => (x.id === r.id ? r : x)))
  const act = async (fn: () => Promise<RepeatFood | void>, done?: string) => {
    try { const r = await fn(); if (r) put(r); if (done) toast('success', done); onChanged() } catch (e) { toast('error', 'Could not change it', (e as Error).message) }
  }
  return (
    <Card>
      <CardHeader title="Repeat foods" subtitle="Logged for you on their days" icon={<Repeat className="h-4 w-4" />} />
      <ul className="divide-y divide-line-soft border-t border-line-soft">
        {list.map(r => (
          <li key={r.id} className="px-4 py-3 sm:px-5">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <p className={clsx('line-clamp-2 text-[15px] leading-snug sm:text-sm', !r.active && 'text-fg-dim')}>{r.name}</p>
                <p className="mt-0.5 text-xs text-fg-dim">{r.active ? r.days_text : 'Paused'}, {MEAL[r.meal] ?? r.meal}, {Math.round(r.calories)} kcal</p>
              </div>
              <button aria-label={r.active ? `Pause ${r.name}` : `Resume ${r.name}`} onClick={() => act(() => nutritionApi.editRepeat(r.id, { active: !r.active }), r.active ? 'Paused' : 'Resumed')}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-fg-dim hover:text-fg sm:h-8 sm:w-8">{r.active ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</button>
              {confirm === r.id
                ? <Button size="sm" variant="danger" onClick={() => act(async () => { await nutritionApi.stopRepeat(r.id); setList(l => (l ?? []).filter(x => x.id !== r.id)) }, 'Stopped. Foods already logged stay.')}>Stop?</Button>
                : <button aria-label={`Stop repeating ${r.name}`} onClick={() => setConfirm(r.id)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-fg-dim hover:text-coral sm:h-8 sm:w-8"><Trash2 className="h-4 w-4" /></button>}
            </div>
            {editing === r.id ? (
              <div className="mt-2.5">
                <DayPicker value={days} onChange={setDays} />
                <div className="mt-2.5 flex gap-2">
                  <Button size="sm" disabled={days.length === 0} onClick={() => act(() => nutritionApi.editRepeat(r.id, { weekdays: days }), 'Days changed').then(() => setEditing(null))}>Save days</Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
                </div>
              </div>
            ) : r.active && <button onClick={() => { setEditing(r.id); setDays(r.weekdays) }} className="mt-1 min-h-9 text-[13px] text-lime hover:underline">Change days</button>}
          </li>
        ))}
      </ul>
    </Card>
  )
}
