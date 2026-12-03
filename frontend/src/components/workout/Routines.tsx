import clsx from 'clsx'
import { ArrowDown, ArrowUp, Check, Dumbbell, Link2, ListPlus, Minus, Pencil, Play, Plus, Search, Trash2, User as UserIcon, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Badge, Button, Card, CardHeader, Chip, EmptyState, Input, Label, Modal, Segmented, Select, Skeleton, Textarea } from '../ui'
import { useToast } from '../../context/ToastContext'
import { routineApi, type CustomExerciseIn } from '../../services/fitai'
import type { CatalogueExercise, ExerciseKind, Routine } from '../../types'
import { cap, MUSCLES } from '../../utils/format'

const REST = [30, 45, 60, 75, 90, 120, 150, 180, 240] as const
const GEAR = [['barbell', 'Barbell'], ['dumbbells', 'Dumbbells'], ['kettlebell', 'Kettlebell'], ['machines', 'Machine'], ['cables', 'Cables'], ['bands', 'Bands']] as const
const KIND_TEXT: Record<ExerciseKind, string> = { weighted: 'Weight and reps', bodyweight: 'Reps only', timed: 'Time' }
const DEFAULT_REPS: Record<ExerciseKind, string> = { weighted: '8–12', bodyweight: '10–15', timed: '30 sec' }

type Item = { exercise_id: string; name: string; muscle: string; kind: ExerciseKind; custom: boolean; sets: number; reps: string; rest_seconds: number; missing?: boolean; superset_next?: boolean }

const restText = (s: number) => (s <= 120 ? `${s}s` : s % 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s / 60} min`)

/* ---------------- your own exercise ---------------- */

export function CustomExerciseSheet({ open, onClose, editing, onSaved }: { open: boolean; onClose: () => void; editing?: CatalogueExercise | null; onSaved: (e: CatalogueExercise) => void }) {
  const toast = useToast()
  const blank: CustomExerciseIn = { name: '', muscle: 'chest', secondary: [], kind: 'weighted', equipment: ['dumbbells'], notes: '' }
  const [f, setF] = useState<CustomExerciseIn>(blank)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!open) return
    setF(editing ? { name: editing.name, muscle: editing.muscle, secondary: editing.secondary, kind: editing.kind, equipment: editing.equipment.filter(g => g !== 'bodyweight'), notes: editing.notes ?? '' } : blank)
  }, [open, editing]) // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    if (f.name.trim().length < 2) return toast('error', 'Give the exercise a name')
    setBusy(true)
    try {
      const out = editing?.id ? await routineApi.editExercise(editing.id, f) : await routineApi.addExercise(f)
      toast('success', editing ? 'Exercise updated' : 'Exercise added', out.name); onSaved(out); onClose()
    } catch (e) { toast('error', 'Could not save', (e as Error).message) } finally { setBusy(false) }
  }
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v])
  return (
    <Modal open={open} onClose={onClose} title={editing ? 'Edit your exercise' : 'Your own exercise'}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} loading={busy}>{editing ? 'Save changes' : 'Add exercise'}</Button></>}>
      <div className="space-y-4">
        <div><Label htmlFor="cx-name">Name</Label><Input id="cx-name" maxLength={80} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="e.g. Landmine press" /></div>
        <div><Label>Main muscle</Label>
          <div className="flex flex-wrap gap-1.5">{[...MUSCLES, 'cardio'].map(m => <Chip key={m} active={f.muscle === m} onClick={() => setF({ ...f, muscle: m, secondary: f.secondary.filter(x => x !== m) })}>{cap(m)}</Chip>)}</div></div>
        {f.muscle !== 'cardio' && (
          <div><Label hint="Up to 3">Also works</Label>
            <div className="flex flex-wrap gap-1.5">{MUSCLES.filter(m => m !== f.muscle).map(m => <Chip key={m} active={f.secondary.includes(m)} onClick={() => setF({ ...f, secondary: f.secondary.includes(m) || f.secondary.length < 3 ? toggle(f.secondary, m) : f.secondary })}>{cap(m)}</Chip>)}</div></div>
        )}
        <div><Label>How you log it</Label>
          <Segmented size="sm" options={[['weighted', 'Weight + reps'], ['bodyweight', 'Reps'], ['timed', 'Time']] as const} value={f.kind} onChange={v => setF({ ...f, kind: v })} /></div>
        {f.kind === 'weighted' && (
          <div><Label>Equipment</Label>
            <div className="flex flex-wrap gap-1.5">{GEAR.map(([v, l]) => <Chip key={v} active={f.equipment.includes(v)} onClick={() => setF({ ...f, equipment: toggle(f.equipment, v) })}>{l}</Chip>)}</div>
            <p className="mt-1.5 text-[11.5px] text-fg-dim">Barbell or dumbbells turn on the warm-up and plate helper.</p></div>
        )}
        <div><Label htmlFor="cx-notes" hint="Optional">How to do it</Label><Textarea id="cx-notes" rows={3} maxLength={500} value={f.notes ?? ''} onChange={e => setF({ ...f, notes: e.target.value })} placeholder="Set-up and cues, for your own reference" /></div>
      </div>
    </Modal>
  )
}

/* ---------------- picking exercises ---------------- */

function ExercisePicker({ open, onClose, catalogue, chosen, onAdd, onCreated }: { open: boolean; onClose: () => void; catalogue: CatalogueExercise[]; chosen: Set<string>; onAdd: (e: CatalogueExercise) => void; onCreated: (e: CatalogueExercise) => void }) {
  const [q, setQ] = useState('')
  const [muscle, setMuscle] = useState('all')
  const [creating, setCreating] = useState(false)
  useEffect(() => { if (open) { setQ(''); setMuscle('all') } }, [open])
  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    return catalogue.filter(e => (muscle === 'all' || (muscle === 'mine' ? e.custom : e.muscle === muscle)) && words.every(w => `${e.name} ${e.muscle}`.toLowerCase().includes(w)))
  }, [catalogue, q, muscle])
  return (
    <>
      <Modal open={open} onClose={onClose} title="Add exercises" footer={<Button onClick={onClose}>Done</Button>}>
        <div className="space-y-3">
          <Input aria-label="Search exercises" icon={<Search className="h-4 w-4" />} value={q} onChange={e => setQ(e.target.value)} placeholder="Search, e.g. row or squat" />
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
            {['all', 'mine', ...MUSCLES, 'cardio'].map(m => <div key={m} className="shrink-0"><Chip active={muscle === m} onClick={() => setMuscle(m)}>{m === 'all' ? 'All' : m === 'mine' ? 'Yours' : cap(m)}</Chip></div>)}
          </div>
          <button onClick={() => setCreating(true)} className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-dashed border-line-strong px-3.5 text-left text-sm text-fg-muted transition hover:border-lime/50 hover:text-fg">
            <Plus className="h-4 w-4 text-lime" />Create your own exercise
          </button>
          <ul className="divide-y divide-line-soft" aria-label="Exercises">
            {list.length === 0 && <li className="py-6 text-center text-sm text-fg-muted">No exercise matches. Create your own instead.</li>}
            {list.map(e => {
              const added = chosen.has(e.exercise_id)
              return (
                <li key={e.exercise_id}>
                  <button onClick={() => onAdd(e)} className="flex min-h-14 w-full items-center gap-3 py-2 text-left">
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 text-sm font-medium"><span className="truncate">{e.name}</span>{e.custom && <Badge tone="lime">Yours</Badge>}</span>
                      <span className="text-[12px] text-fg-dim">{cap(e.muscle)}, {KIND_TEXT[e.kind].toLowerCase()}</span>
                    </span>
                    <span className={clsx('flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition', added ? 'border-lime bg-lime text-ink-950' : 'border-line text-fg-dim')}>
                      {added ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}<span className="sr-only">{added ? 'Added, tap to add again' : 'Add'}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </Modal>
      <CustomExerciseSheet open={creating} onClose={() => setCreating(false)} onSaved={e => { onCreated(e); onAdd(e) }} />
    </>
  )
}

/* ---------------- building a routine ---------------- */

function Stepper({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  return (
    <div className="flex items-center rounded-xl border border-line bg-ink-900" role="group" aria-label={label}>
      <button type="button" aria-label={`Fewer ${label.toLowerCase()}`} disabled={value <= 1} onClick={() => onChange(value - 1)} className="flex h-11 w-10 items-center justify-center text-fg-muted disabled:opacity-30 sm:h-9 sm:w-8"><Minus className="h-3.5 w-3.5" /></button>
      <span className="min-w-6 text-center text-sm tabular-nums" aria-live="polite">{value}</span>
      <button type="button" aria-label={`More ${label.toLowerCase()}`} disabled={value >= 10} onClick={() => onChange(value + 1)} className="flex h-11 w-10 items-center justify-center text-fg-muted disabled:opacity-30 sm:h-9 sm:w-8"><Plus className="h-3.5 w-3.5" /></button>
    </div>
  )
}

export function RoutineEditor({ open, onClose, routine, onSaved, onDeleted }: { open: boolean; onClose: () => void; routine: Routine | null; onSaved: (r: Routine) => void; onDeleted?: (id: number) => void }) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [items, setItems] = useState<Item[]>([])
  const [catalogue, setCatalogue] = useState<CatalogueExercise[]>([])
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  useEffect(() => {
    if (!open) return
    setConfirmDelete(false)
    routineApi.catalogue().then(setCatalogue).catch(() => undefined)
    setName(routine?.name ?? '')
    setItems((routine?.exercises ?? []).map(x => ({ exercise_id: x.exercise_id, name: x.name, muscle: x.muscle, custom: x.custom, missing: x.missing,
      kind: x.timed ? 'timed' : 'weighted', sets: x.sets, reps: x.reps, rest_seconds: x.rest_seconds, superset_next: !!x.superset_next })))
  }, [open, routine])
  const add = (e: CatalogueExercise) => setItems(list => [...list, { exercise_id: e.exercise_id, name: e.name, muscle: e.muscle, kind: e.kind, custom: e.custom,
    sets: 3, reps: DEFAULT_REPS[e.kind], rest_seconds: e.kind === 'weighted' ? 90 : 60 }])
  const patch = (i: number, p: Partial<Item>) => setItems(list => list.map((x, j) => (j === i ? { ...x, ...p } : x)))
  const move = (i: number, by: number) => setItems(list => { const n = [...list]; const [x] = n.splice(i, 1); n.splice(i + by, 0, x); return n })
  const save = async () => {
    if (!name.trim()) return toast('error', 'Give the routine a name')
    if (items.length === 0) return toast('error', 'Add at least one exercise')
    setBusy(true)
    const body = items.map((x, i) => ({ exercise_id: x.exercise_id, sets: x.sets, reps: x.reps, rest_seconds: x.rest_seconds, superset_next: !!x.superset_next && i < items.length - 1 }))
    try {
      const r = routine ? await routineApi.update(routine.id, name.trim(), body) : await routineApi.create(name.trim(), body)
      toast('success', routine ? 'Routine saved' : 'Routine created', r.name); onSaved(r); onClose()
    } catch (e) { toast('error', 'Could not save', (e as Error).message) } finally { setBusy(false) }
  }
  const remove = async () => {
    if (!routine) return
    if (!confirmDelete) return setConfirmDelete(true)
    try { await routineApi.remove(routine.id); toast('info', 'Routine deleted', routine.name); onDeleted?.(routine.id); onClose() } catch (e) { toast('error', 'Could not delete', (e as Error).message) }
  }
  return (
    <>
      <Modal open={open} onClose={onClose} title={routine ? 'Edit routine' : 'New routine'} wide
        footer={<>
          {routine && <Button variant={confirmDelete ? 'danger' : 'ghost'} className="mr-auto" icon={<Trash2 className="h-4 w-4" />} onClick={remove}>{confirmDelete ? 'Tap again to delete' : 'Delete'}</Button>}
          <Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} loading={busy}>Save routine</Button></>}>
        <div className="space-y-4">
          <div><Label htmlFor="rt-name">Name</Label><Input id="rt-name" maxLength={80} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Push day, Home 30 minutes" /></div>
          <div>
            <Label hint={items.length ? `${items.length} ${items.length === 1 ? 'exercise' : 'exercises'}, ${items.reduce((t, x) => t + x.sets, 0)} sets` : undefined}>Exercises</Label>
            <ol className="space-y-2.5">
              {items.map((x, i) => (
                <li key={`${x.exercise_id}-${i}`} className="rounded-2xl border border-line bg-ink-900/60 p-3">
                  <div className="flex items-start gap-2">
                    <span className="mt-0.5 text-[11px] tabular-nums text-fg-dim">{String(i + 1).padStart(2, '0')}</span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 text-[15px] font-semibold leading-snug"><span className="line-clamp-2">{x.name}</span>{x.custom && <Badge tone="lime">Yours</Badge>}</p>
                      <p className="text-[12px] capitalize text-fg-dim">{x.muscle}{x.missing ? ', deleted from your exercises' : ''}</p>
                    </div>
                    <div className="-mr-1 -mt-1 flex">
                      <button aria-label={`Move ${x.name} up`} disabled={i === 0} onClick={() => move(i, -1)} className="flex h-10 w-10 items-center justify-center rounded-lg text-fg-dim hover:text-fg disabled:opacity-25 sm:h-8 sm:w-8"><ArrowUp className="h-4 w-4" /></button>
                      <button aria-label={`Move ${x.name} down`} disabled={i === items.length - 1} onClick={() => move(i, 1)} className="flex h-10 w-10 items-center justify-center rounded-lg text-fg-dim hover:text-fg disabled:opacity-25 sm:h-8 sm:w-8"><ArrowDown className="h-4 w-4" /></button>
                      <button aria-label={`Remove ${x.name}`} onClick={() => setItems(list => list.filter((_, j) => j !== i))} className="flex h-10 w-10 items-center justify-center rounded-lg text-fg-dim hover:text-coral sm:h-8 sm:w-8"><X className="h-4 w-4" /></button>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-[auto_1fr_1fr] items-end gap-2">
                    <div><p className="mb-1 text-[11.5px] text-fg-dim">Sets</p><Stepper label="Sets" value={x.sets} onChange={v => patch(i, { sets: v })} /></div>
                    <div><label htmlFor={`reps-${i}`} className="mb-1 block text-[11.5px] text-fg-dim">{x.kind === 'timed' ? 'Time' : 'Reps'}</label>
                      <Input id={`reps-${i}`} maxLength={12} value={x.reps} onChange={e => patch(i, { reps: e.target.value })} className="!h-11 sm:!h-9" placeholder={DEFAULT_REPS[x.kind]} /></div>
                    <div><label htmlFor={`rest-${i}`} className="mb-1 block text-[11.5px] text-fg-dim">Rest</label>
                      <Select id={`rest-${i}`} value={x.rest_seconds} onChange={e => patch(i, { rest_seconds: +e.target.value })} className="!h-11 sm:!h-9">
                        {(REST.includes(x.rest_seconds as (typeof REST)[number]) ? REST : [...REST, x.rest_seconds].sort((a, b) => a - b)).map(s => <option key={s} value={s}>{restText(s)}</option>)}
                      </Select></div>
                  </div>
                  {i < items.length - 1 && (
                    <button type="button" onClick={() => patch(i, { superset_next: !x.superset_next })} aria-pressed={!!x.superset_next}
                      className={clsx('mt-2.5 flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-[13px] transition sm:min-h-8', x.superset_next ? 'bg-sky/15 text-sky' : 'text-fg-dim hover:text-fg')}>
                      <Link2 className="h-3.5 w-3.5" />{x.superset_next ? `Superset with ${items[i + 1].name}` : 'Superset with the next exercise'}
                    </button>
                  )}
                </li>
              ))}
            </ol>
            <Button variant="secondary" full className="mt-3" icon={<ListPlus className="h-4 w-4" />} onClick={() => setPicking(true)}>Add exercises</Button>
          </div>
        </div>
      </Modal>
      <ExercisePicker open={picking} onClose={() => setPicking(false)} catalogue={catalogue} chosen={new Set(items.map(x => x.exercise_id))}
        onAdd={add} onCreated={e => setCatalogue(c => [e, ...c])} />
    </>
  )
}

/* ---------------- the Routines tab ---------------- */

export function RoutinesTab({ onStart, busy }: { onStart: (r: Routine) => void; busy: boolean }) {
  const toast = useToast()
  const [routines, setRoutines] = useState<Routine[] | null>(null)
  const [mine, setMine] = useState<CatalogueExercise[]>([])
  const [editing, setEditing] = useState<Routine | null>(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [exEditing, setExEditing] = useState<CatalogueExercise | null>(null)
  const [exOpen, setExOpen] = useState(false)
  const [confirmEx, setConfirmEx] = useState<string | null>(null)
  const load = () => {
    routineApi.list().then(setRoutines).catch(e => { setRoutines([]); toast('error', 'Could not load routines', (e as Error).message) })
    routineApi.catalogue().then(c => setMine(c.filter(x => x.custom))).catch(() => undefined)
  }
  useEffect(load, []) // eslint-disable-line react-hooks/exhaustive-deps
  const openEditor = (r: Routine | null) => { setEditing(r); setEditorOpen(true) }
  const removeExercise = async (e: CatalogueExercise) => {
    if (!e.id) return
    if (confirmEx !== e.exercise_id) return setConfirmEx(e.exercise_id)
    setConfirmEx(null)
    try { await routineApi.removeExercise(e.id); setMine(m => m.filter(x => x.id !== e.id)); toast('info', 'Exercise deleted', 'Past workouts and routines keep it.'); load() } catch (err) { toast('error', 'Could not delete', (err as Error).message) }
  }
  if (!routines) return <div className="space-y-4"><Skeleton className="h-36" /><Skeleton className="h-36" /></div>
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-fg-muted">Your own workouts. Start one any day, alongside or instead of your plan. Its sets count towards your lifts, records and muscle map.</p>
        <Button icon={<Plus className="h-4 w-4" />} onClick={() => openEditor(null)}>New routine</Button>
      </div>
      {routines.length === 0 ? (
        <EmptyState icon={<Dumbbell className="h-5 w-5" />} title="No routines yet"
          text="Build one from the exercise library and your own exercises. You can also save any finished workout as a routine from its summary."
          action={<Button onClick={() => openEditor(null)} icon={<Plus className="h-4 w-4" />}>Build a routine</Button>} />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {routines.map(r => (
            <Card key={r.id} className="flex flex-col p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate text-[17px] font-semibold">{r.name}</h3>
                  <p className="mt-0.5 text-[12.5px] text-fg-muted">{r.exercises.length} {r.exercises.length === 1 ? 'exercise' : 'exercises'}, {r.sets} sets, about {r.minutes} min</p>
                </div>
                <button aria-label={`Edit ${r.name}`} onClick={() => openEditor(r)} className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-dim hover:bg-white/5 hover:text-fg sm:h-9 sm:w-9"><Pencil className="h-4 w-4" /></button>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">{r.muscles.slice(0, 5).map(m => <span key={m} className="rounded-md bg-white/[0.05] px-2 py-0.5 text-[11.5px] capitalize text-fg-muted">{m}</span>)}</div>
              <ol className="mt-3 space-y-1 text-[13px] text-fg-muted">
                {r.exercises.slice(0, 4).map((x, i) => <li key={i} className="flex justify-between gap-3"><span className="truncate">{x.name}</span><span className="shrink-0 tabular-nums text-fg-dim">{x.sets} × {x.reps}</span></li>)}
                {r.exercises.length > 4 && <li className="text-fg-dim">and {r.exercises.length - 4} more</li>}
              </ol>
              <div className="mt-auto flex items-center justify-between gap-3 pt-4">
                <span className="text-[11.5px] text-fg-dim">{r.last_used_at ? `Last done ${new Date(r.last_used_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : 'Not done yet'}</span>
                <Button size="sm" icon={<Play className="h-3.5 w-3.5" />} loading={busy} onClick={() => onStart(r)}>Start</Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <CardHeader title="Your exercises" subtitle="Moves that aren't in the library" icon={<UserIcon className="h-4 w-4" />}
          action={<Button size="sm" variant="secondary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => { setExEditing(null); setExOpen(true) }}>Add</Button>} />
        <div className="p-2">
          {mine.length === 0 && <p className="px-3 py-4 text-sm text-fg-muted">None yet. Add a machine from your gym or a move you like; it then shows up when you build routines.</p>}
          {mine.map(e => (
            <div key={e.exercise_id} className="flex items-center gap-2 rounded-xl px-3 py-1.5">
              <div className="min-w-0 flex-1 py-1"><p className="truncate text-sm font-medium">{e.name}</p><p className="text-[12px] text-fg-dim">{cap(e.muscle)}{e.secondary.length ? ` + ${e.secondary.join(', ')}` : ''}, {KIND_TEXT[e.kind].toLowerCase()}</p></div>
              <button aria-label={`Edit ${e.name}`} onClick={() => { setExEditing(e); setExOpen(true) }} className="flex h-11 w-11 items-center justify-center rounded-lg text-fg-dim hover:text-fg sm:h-9 sm:w-9"><Pencil className="h-4 w-4" /></button>
              {confirmEx === e.exercise_id
                ? <Button size="sm" variant="danger" onClick={() => removeExercise(e)}>Delete?</Button>
                : <button aria-label={`Delete ${e.name}`} onClick={() => removeExercise(e)} className="flex h-11 w-11 items-center justify-center rounded-lg text-fg-dim hover:text-coral sm:h-9 sm:w-9"><Trash2 className="h-4 w-4" /></button>}
            </div>
          ))}
        </div>
      </Card>

      <RoutineEditor open={editorOpen} onClose={() => setEditorOpen(false)} routine={editing}
        onSaved={r => setRoutines(list => [r, ...(list ?? []).filter(x => x.id !== r.id)])} onDeleted={id => setRoutines(list => (list ?? []).filter(x => x.id !== id))} />
      <CustomExerciseSheet open={exOpen} onClose={() => setExOpen(false)} editing={exEditing}
        onSaved={e => { setMine(m => [e, ...m.filter(x => x.exercise_id !== e.exercise_id)].sort((a, b) => a.name.localeCompare(b.name))); load() }} />
    </div>
  )
}
