import clsx from 'clsx'
import { HeartPulse, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { TrendChart } from '../charts/LazyCharts'
import { Button, Card, CardHeader, Input, Label, Modal, Segmented, Skeleton } from '../ui'
import { useToast } from '../../context/ToastContext'
import { measureApi } from '../../services/fitai'
import type { HealthMeasure, HealthMeasureDetail, MeasurePreset, MeasureRange } from '../../types'
import { shortDate, todayISO } from '../../utils/format'

const RANGES = [['1m', '1M'], ['3m', '3M'], ['6m', '6M'], ['1y', '1Y'], ['all', 'All']] as const
const num = (v: number) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : String(Math.round(v * 100) / 100))
const withUnit = (v: number, unit: string) => `${num(v)}${unit ? (unit.startsWith('/') || unit === '%' ? unit : ` ${unit}`) : ''}`

function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return <span className="w-16" />
  const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 62 + 1},${22 - ((v - lo) / span) * 20}`).join(' ')
  return <svg viewBox="0 0 64 24" className="h-6 w-16 shrink-0" aria-hidden><polyline points={pts} fill="none" stroke="rgb(var(--lime))" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" /></svg>
}

function Change({ m }: { m: HealthMeasure }) {
  if (m.change_30d == null) return <span className="text-[12px] text-fg-dim">{m.count === 1 ? '1 reading' : `${m.count} readings`}</span>
  const sign = m.change_30d > 0 ? '+' : ''
  return <span className={clsx('text-[12px] tabular-nums', m.good === true ? 'text-moss-400' : m.good === false ? 'text-amber' : 'text-fg-muted')}>{sign}{withUnit(m.change_30d, m.unit)} in 30 days</span>
}

/* ---------- add a measure ---------- */

function AddMeasure({ open, onClose, presets, tracked, onAdded }: { open: boolean; onClose: () => void; presets: MeasurePreset[]; tracked: Set<string>; onAdded: (m: HealthMeasure) => void }) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [unit, setUnit] = useState('')
  const [better, setBetter] = useState<'up' | 'down' | 'none'>('none')
  const [busy, setBusy] = useState<string | null>(null)
  useEffect(() => { if (open) { setName(''); setUnit(''); setBetter('none') } }, [open])
  const add = async (n: string, u: string, b: string, key: string) => {
    setBusy(key)
    try { const m = await measureApi.add(n, u, b); toast('success', `Tracking ${m.name}`); onAdded(m); onClose() }
    catch (e) { toast('error', 'Could not add', (e as Error).message) } finally { setBusy(null) }
  }
  const open_ = presets.filter(p => !tracked.has(p.name.toLowerCase()))
  return (
    <Modal open={open} onClose={onClose} title="Track something new">
      <div className="space-y-5">
        {open_.length > 0 && (
          <div><Label>Quick picks</Label>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {open_.map(p => (
                <li key={p.key}><button disabled={!!busy} onClick={() => add(p.name, p.unit, p.better, p.key)}
                  className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-line bg-ink-900 px-3.5 py-2 text-left text-sm transition hover:border-lime/50 disabled:opacity-60">
                  <span>{p.name}</span><span className="shrink-0 text-[12px] text-fg-dim">{busy === p.key ? 'Adding…' : p.unit}</span></button></li>
              ))}
            </ul></div>
        )}
        <div className="space-y-3 border-t border-line-soft pt-4">
          <p className="text-sm font-medium">Or your own</p>
          <div className="grid grid-cols-[1fr_7rem] gap-2">
            <div><Label htmlFor="ms-name">Name</Label><Input id="ms-name" maxLength={40} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Grip strength" /></div>
            <div><Label htmlFor="ms-unit" hint="Optional">Unit</Label><Input id="ms-unit" maxLength={12} value={unit} onChange={e => setUnit(e.target.value)} placeholder="kg" /></div>
          </div>
          <div><Label>When it goes up, that's</Label>
            <Segmented size="sm" options={[['up', 'Good'], ['down', 'Not good'], ['none', 'Neither']] as const} value={better} onChange={setBetter} /></div>
          <Button full loading={busy === 'custom'} disabled={name.trim().length < 2} onClick={() => add(name.trim(), unit.trim(), better, 'custom')}>Start tracking</Button>
        </div>
      </div>
    </Modal>
  )
}

/* ---------- one measure: chart, log, history ---------- */

function MeasureSheet({ id, onClose, onChanged, onRemoved }: { id: number | null; onClose: () => void; onChanged: (m: HealthMeasure) => void; onRemoved: (id: number) => void }) {
  const toast = useToast()
  const [range, setRange] = useState<MeasureRange>('3m')
  const [d, setD] = useState<HealthMeasureDetail | null>(null)
  const [value, setValue] = useState('')
  const [on, setOn] = useState(todayISO())
  const [busy, setBusy] = useState(false)
  const [all, setAll] = useState(false)
  const [editing, setEditing] = useState(false)
  const [eName, setEName] = useState('')
  const [eUnit, setEUnit] = useState('')
  const [eBetter, setEBetter] = useState<'up' | 'down' | 'none'>('none')
  const [confirm, setConfirm] = useState(false)
  const load = (r = range) => { if (id != null) measureApi.detail(id, r).then(setD).catch(e => toast('error', 'Could not load', (e as Error).message)) }
  useEffect(() => { if (id != null) { setD(null); setValue(''); setOn(todayISO()); setAll(false); setEditing(false); setConfirm(false); load() } }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(range) }, [range]) // eslint-disable-line react-hooks/exhaustive-deps
  const log = async () => {
    const v = parseFloat(value.replace(',', '.'))
    if (Number.isNaN(v) || id == null) return toast('error', 'Enter a number')
    setBusy(true)
    try { const s = await measureApi.log(id, v, on); setValue(''); onChanged(s); load(); toast('success', 'Saved', `${withUnit(v, s.unit)} on ${shortDate(on)}`) }
    catch (e) { toast('error', 'Could not save', (e as Error).message) } finally { setBusy(false) }
  }
  const unlog = async (eid: number) => {
    if (id == null) return
    try { await measureApi.unlog(id, eid); load(); const list = await measureApi.list(); const m = list.measures.find(x => x.id === id); if (m) onChanged(m) } catch (e) { toast('error', 'Could not delete', (e as Error).message) }
  }
  const saveEdit = async () => {
    if (id == null) return
    try { const m = await measureApi.edit(id, eName.trim(), eUnit.trim(), eBetter); onChanged(m); setEditing(false); load() } catch (e) { toast('error', 'Could not save', (e as Error).message) }
  }
  const remove = async () => {
    if (id == null) return
    if (!confirm) return setConfirm(true)
    try { await measureApi.remove(id); toast('info', 'Measure removed', d?.name); onRemoved(id); onClose() } catch (e) { toast('error', 'Could not remove', (e as Error).message) }
  }
  const pts = d?.points ?? []
  const shown = all ? [...pts].reverse() : [...pts].reverse().slice(0, 8)
  return (
    <Modal open={id != null} onClose={onClose} title={d?.name ?? 'Measure'} wide
      footer={<>
        <Button variant={confirm ? 'danger' : 'ghost'} className="mr-auto" icon={<Trash2 className="h-4 w-4" />} onClick={remove}>{confirm ? 'Tap again to remove' : 'Remove'}</Button>
        {d && !editing && <Button variant="ghost" icon={<Pencil className="h-4 w-4" />} onClick={() => { setEName(d.name); setEUnit(d.unit); setEBetter(d.better); setEditing(true) }}>Edit</Button>}
        <Button onClick={onClose}>Done</Button></>}>
      {!d ? <Skeleton className="h-72" /> : (
        <div className="space-y-5">
          {editing && (
            <div className="space-y-3 rounded-2xl border border-line bg-ink-900/60 p-4">
              <div className="grid grid-cols-[1fr_7rem] gap-2">
                <div><Label htmlFor="me-name">Name</Label><Input id="me-name" maxLength={40} value={eName} onChange={e => setEName(e.target.value)} /></div>
                <div><Label htmlFor="me-unit">Unit</Label><Input id="me-unit" maxLength={12} value={eUnit} onChange={e => setEUnit(e.target.value)} /></div>
              </div>
              <div><Label>When it goes up, that's</Label><Segmented size="sm" options={[['up', 'Good'], ['down', 'Not good'], ['none', 'Neither']] as const} value={eBetter} onChange={setEBetter} /></div>
              <div className="flex gap-2"><Button size="sm" onClick={saveEdit} disabled={eName.trim().length < 2}>Save</Button><Button size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button></div>
            </div>
          )}
          <div className="grid grid-cols-[1fr_auto] items-end gap-2 sm:grid-cols-[1fr_10rem_auto]">
            <div><Label htmlFor="ms-val">New reading</Label><Input id="ms-val" inputMode="decimal" value={value} onChange={e => setValue(e.target.value)} onKeyDown={e => e.key === 'Enter' && log()} suffix={d.unit || undefined} placeholder={d.latest ? num(d.latest.value) : ''} /></div>
            <div className="col-span-2 row-start-2 sm:col-span-1 sm:row-start-1 sm:col-start-2"><Label htmlFor="ms-date">Date</Label><Input id="ms-date" type="date" max={todayISO()} value={on} onChange={e => setOn(e.target.value)} /></div>
            <Button onClick={log} loading={busy} className="h-12 sm:h-11">Save</Button>
          </div>
          <div>
            <Segmented size="sm" options={RANGES} value={range} onChange={setRange} />
            {d.stats && (
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                {([['Lowest', d.stats.min], ['Average', d.stats.average], ['Highest', d.stats.max]] as const).map(([l, v]) => (
                  <div key={l} className="rounded-xl bg-white/[0.03] px-2 py-2.5"><dt className="text-[11.5px] text-fg-dim">{l}</dt><dd className="mt-0.5 text-[15px] font-semibold tabular-nums">{withUnit(v, d.unit)}</dd></div>
                ))}
              </dl>
            )}
            <div className="-mx-2 mt-3">
              {pts.length >= 2 ? <TrendChart data={pts} unit={d.unit} average={d.stats?.average} height={220} />
                : <p className="px-2 py-8 text-center text-sm text-fg-muted">{pts.length === 0 ? 'No readings in this period.' : 'One more reading and a line appears.'}</p>}
            </div>
          </div>
          {pts.length > 0 && (
            <div>
              <p className="mb-1 text-[13px] font-medium text-fg-muted">Readings</p>
              <ul className="divide-y divide-line-soft">
                {shown.map(p => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-1">
                    <span className="text-sm text-fg-muted">{new Date(p.date + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</span>
                    <span className="flex items-center gap-1"><b className="text-sm tabular-nums">{withUnit(p.value, d.unit)}</b>
                      <button aria-label={`Delete reading from ${shortDate(p.date)}`} onClick={() => unlog(p.id)} className="flex h-11 w-11 items-center justify-center rounded-lg text-fg-dim hover:text-coral sm:h-8 sm:w-8"><Trash2 className="h-3.5 w-3.5" /></button></span>
                  </li>
                ))}
              </ul>
              {pts.length > 8 && !all && <Button variant="ghost" size="sm" className="mt-1" onClick={() => setAll(true)}>Show all {pts.length}</Button>}
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

/** Health measures the person chooses to track, next to weight and body measurements. */
export function Measures() {
  const toast = useToast()
  const [data, setData] = useState<{ measures: HealthMeasure[]; presets: MeasurePreset[] } | null>(null)
  const [adding, setAdding] = useState(false)
  const [openId, setOpenId] = useState<number | null>(null)
  useEffect(() => { measureApi.list().then(setData).catch(e => toast('error', 'Could not load measures', (e as Error).message)) }, [toast])
  const upsert = (m: HealthMeasure) => setData(d => d && { ...d, measures: d.measures.some(x => x.id === m.id) ? d.measures.map(x => (x.id === m.id ? m : x)) : [...d.measures, m] })
  if (!data) return <Skeleton className="h-48" />
  const tracked = new Set(data.measures.map(m => m.name.toLowerCase()))
  return (
    <Card>
      <CardHeader title="Health measures" subtitle="Anything else you want to follow over time" icon={<HeartPulse className="h-4 w-4" />}
        action={<Button size="sm" variant="secondary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setAdding(true)}>Add</Button>} />
      <div className="p-2">
        {data.measures.length === 0 && (
          <div className="px-3 py-4">
            <p className="text-sm text-fg-muted">Track resting heart rate, sleep, steps, blood sugar or anything you like. Each gets its own chart.</p>
            <div className="mt-3 flex flex-wrap gap-2">{data.presets.slice(0, 3).map(p => <Button key={p.key} size="sm" variant="secondary" icon={<Plus className="h-3.5 w-3.5" />}
              onClick={async () => { try { const m = await measureApi.add(p.name, p.unit, p.better); upsert(m); setOpenId(m.id) } catch (e) { toast('error', 'Could not add', (e as Error).message) } }}>{p.name}</Button>)}</div>
          </div>
        )}
        {data.measures.map(m => (
          <button key={m.id} onClick={() => setOpenId(m.id)} className="flex min-h-16 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-white/[0.03]">
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 text-sm font-medium leading-snug">{m.name}</span>
              <Change m={m} />
            </span>
            <Spark values={m.spark} />
            <span className="w-24 shrink-0 text-right">
              <span className="block text-[17px] font-semibold tabular-nums">{m.latest ? withUnit(m.latest.value, m.unit) : '–'}</span>
              <span className="text-[11.5px] text-fg-dim">{m.latest ? shortDate(m.latest.on) : 'No readings'}</span>
            </span>
          </button>
        ))}
      </div>
      <p className="px-5 pb-4 text-[11.5px] text-fg-dim">For your own tracking, not diagnosis. If a reading worries you, talk to a doctor.</p>
      <AddMeasure open={adding} onClose={() => setAdding(false)} presets={data.presets} tracked={tracked} onAdded={m => { upsert(m); setOpenId(m.id) }} />
      <MeasureSheet id={openId} onClose={() => setOpenId(null)} onChanged={upsert} onRemoved={id => setData(d => d && { ...d, measures: d.measures.filter(x => x.id !== id) })} />
    </Card>
  )
}
