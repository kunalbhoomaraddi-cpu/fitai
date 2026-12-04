import clsx from 'clsx'
import { Check, ChevronLeft, ChevronRight, Pause, Pencil, Play, Plus, RotateCcw, Square, Trash2, Volume2, VolumeX } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Badge, Button, Card, CardHeader, Input, Label, Modal, PageHeader, Ring, Segmented, Switch } from '../../components/ui'
import { useToast } from '../../context/ToastContext'
import { workoutApi } from '../../services/fitai'
import { beep, buzz, canSpeak, speak, stopSpeaking, unlockCues } from '../../utils/cues'
import { announce, clean, fmt, midCue, PRESETS, segments, totalSecs, type Segment, type TimerSetup } from '../../utils/intervals'

const SAVED_KEY = 'fitai.timers'
const PREFS_KEY = 'fitai.timer.prefs'
const load = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) as T : d } catch { return d } }
const store = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage blocked */ } }

const COLOR: Record<Segment['kind'], string> = { prep: 'rgb(var(--amber))', work: 'rgb(var(--lime))', rest: 'rgb(var(--sky))', cooldown: 'rgb(var(--sky))' }
const WORD: Record<Segment['kind'], string> = { prep: 'Get ready', work: 'Work', rest: 'Rest', cooldown: 'Cool down' }

function summary(t: TimerSetup) {
  const segs = segments(t)
  const len = fmt(totalSecs(segs))
  if (t.kind === 'flow') return `${t.moves.length} poses, ${len}`
  const sets = (t.sets ?? 1) > 1 ? ` × ${t.sets} sets` : ''
  return `${t.work}s on${t.rest ? `, ${t.rest}s off` : ''}, ${t.rounds} rounds${sets}, ${len}`
}

/** Keep the screen on while the timer runs. */
function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on) return
    type Lock = { release: () => Promise<void> }
    const wl = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<Lock> } }).wakeLock
    if (!wl) return
    let lock: Lock | null = null
    const get = () => { if (document.visibilityState === 'visible') wl.request('screen').then(l => { lock = l }).catch(() => undefined) }
    get(); document.addEventListener('visibilitychange', get)
    return () => { document.removeEventListener('visibilitychange', get); lock?.release().catch(() => undefined) }
  }, [on])
}

type Run = { i: number; endAt: number; pausedLeft: number | null; startedAt: number; pausedMs: number; pausedAt: number | null; done: boolean }

function Runner({ setup, onExit }: { setup: TimerSetup; onExit: () => void }) {
  const toast = useToast()
  const segs = useRef(segments(setup)).current
  const [prefs, setPrefs] = useState(() => load(PREFS_KEY, { voice: true, beeps: true }))
  const setPref = (k: 'voice' | 'beeps', v: boolean) => { const n = { ...prefs, [k]: v }; setPrefs(n); store(PREFS_KEY, n); if (!v && k === 'voice') stopSpeaking() }
  const [run, setRun] = useState<Run>(() => ({ i: 0, endAt: Date.now() + segs[0].secs * 1000, pausedLeft: null, startedAt: Date.now(), pausedMs: 0, pausedAt: null, done: false }))
  const [now, setNow] = useState(Date.now())
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const lastCue = useRef<string>('')
  // fit ring and controls on short phone screens without scrolling mid-workout
  // Fit the ring to the space actually free on this screen (browser bars, banners and the bottom menu all take
  // some), so pause and skip are never under the menu mid-workout.
  const cardRef = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState({ ring: 230, tight: false })
  const { ring, tight } = fit
  useLayoutEffect(() => {
    // Everything in the card except the ring is about 359 px tall (308 px in the compact layout).
    const measure = () => {
      const card = cardRef.current
      if (!card) return
      const navTop = Math.min(window.innerHeight, ...[...document.querySelectorAll('nav')].map(n => n.getBoundingClientRect()).filter(r => r.height && r.top > window.innerHeight / 2).map(r => r.top))
      const avail = navTop - Math.max(0, card.getBoundingClientRect().top) - 12
      const roomy = avail - 359
      setFit(roomy >= 170 ? { ring: Math.min(230, roomy), tight: false } : { ring: Math.max(104, Math.min(170, avail - 308)), tight: true })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [run.done])
  useWakeLock(!run.done && run.pausedLeft == null)

  const seg = segs[Math.min(run.i, segs.length - 1)]
  const leftMs = run.pausedLeft ?? Math.max(0, run.endAt - now)
  const left = Math.ceil(leftMs / 1000)
  const remaining = left + segs.slice(run.i + 1).reduce((t, s) => t + s.secs, 0)
  const total = totalSecs(segs)

  const cue = useCallback((key: string, fn: () => void) => { if (lastCue.current !== key) { lastCue.current = key; fn() } }, [])
  const say = useCallback((text: string) => { if (prefs.voice) speak(text) }, [prefs.voice])

  // announce each segment as it starts
  useEffect(() => {
    if (run.done) return
    cue(`start-${run.i}`, () => { say(announce(seg, setup)); if (prefs.beeps && run.i > 0) beep(true); buzz(seg.kind === 'work' ? [120, 60, 120] : 200) })
  }, [run.i, run.done]) // eslint-disable-line react-hooks/exhaustive-deps

  // the clock: against Date.now(), so throttled phones still finish on time
  useEffect(() => {
    if (run.done || run.pausedLeft != null) return
    if (leftMs <= 0) {
      setRun(r => {
        // catch up if the phone slept through several segments
        let i = r.i + 1, endAt = r.endAt
        while (i < segs.length && endAt + segs[i].secs * 1000 <= Date.now()) { endAt += segs[i].secs * 1000; i++ }
        if (i >= segs.length) return { ...r, i: segs.length - 1, done: true }
        return { ...r, i, endAt: endAt + segs[i].secs * 1000 }
      })
      return
    }
    if (left <= 3 && left >= 1) cue(`c-${run.i}-${left}`, () => { if (prefs.beeps) beep(); else if (left === 3) say('3, 2, 1') })
    const m = midCue(seg, left)
    if (m) cue(`m-${run.i}-${left}`, () => say(m))
    const id = setTimeout(() => setNow(Date.now()), 200)
    return () => clearTimeout(id)
  }, [now, run]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!run.done) return
    if (prefs.beeps) beep(true)
    buzz([200, 100, 200, 100, 400])
    say(`Done! Great work.`)
  }, [run.done]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const v = () => setNow(Date.now()); document.addEventListener('visibilitychange', v); return () => { document.removeEventListener('visibilitychange', v); stopSpeaking() } }, [])

  const togglePause = () => {
    const at = Date.now(); setNow(at)
    setRun(r => r.pausedLeft == null ? { ...r, pausedLeft: Math.max(0, r.endAt - at), pausedAt: at }
      : { ...r, endAt: at + r.pausedLeft, pausedLeft: null, pausedMs: r.pausedMs + (at - (r.pausedAt ?? at)), pausedAt: null })
    if (run.pausedLeft == null) { stopSpeaking() } else say('Go')
  }
  const jump = (d: 1 | -1) => {
    const at = Date.now(); setNow(at)
    setRun(r => {
      const i = Math.min(segs.length - 1, Math.max(0, r.i + d))
      if (d === 1 && r.i === segs.length - 1) return { ...r, done: true, pausedLeft: null }
      return { ...r, i, endAt: at + segs[i].secs * 1000, pausedLeft: r.pausedLeft == null ? null : segs[i].secs * 1000 }
    })
  }
  const elapsedSecs = Math.round(((run.done ? Date.now() : now) - run.startedAt - run.pausedMs - (run.pausedAt ? now - run.pausedAt : 0)) / 1000)
  const save = async () => {
    setSaving(true)
    try {
      await workoutApi.logTimer({ name: setup.name, seconds: Math.max(60, elapsedSecs), kind: setup.kind, rounds: segs.filter(s => s.kind === 'work').length })
      setSaved(true); toast('success', 'Saved to your workouts', 'It counts toward your streak and buddy challenges.')
    } catch (e) { toast('error', 'Could not save', (e as Error).message) } finally { setSaving(false) }
  }
  const stop = () => { stopSpeaking(); onExit() }

  if (run.done) return (
    <Card className="p-6 text-center">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-lime text-ink-950"><Check className="h-7 w-7" /></span>
      <h2 className="mt-4 font-display text-[34px] font-extrabold uppercase leading-none">Done</h2>
      <p className="mt-2 text-sm text-fg-muted">{setup.name}: {fmt(elapsedSecs)} of training, {segs.filter(s => s.kind === 'work').length} {setup.kind === 'flow' ? 'poses' : 'rounds'}.</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {elapsedSecs >= 60 && <Button onClick={save} loading={saving} disabled={saved} icon={<Check className="h-4 w-4" />}>{saved ? 'Saved' : 'Save to my workouts'}</Button>}
        <Button variant="secondary" onClick={onExit} icon={<RotateCcw className="h-4 w-4" />}>Back to timers</Button>
      </div>
      {elapsedSecs < 60 && <p className="mt-3 text-xs text-fg-dim">Sessions under a minute aren't saved.</p>}
    </Card>
  )

  const paused = run.pausedLeft != null
  const ctl = clsx(tight ? 'h-12 w-12' : 'h-14 w-14', 'flex items-center justify-center rounded-2xl border border-line bg-ink-900 text-fg-muted transition hover:text-fg disabled:opacity-30')
  return (
    <div ref={cardRef}><Card className={clsx('overflow-hidden', seg.kind === 'work' ? 'border-lime/40' : seg.kind === 'rest' ? 'border-sky/40' : '')}>
      <div className={clsx('flex items-center justify-between gap-2 border-b border-line-soft px-4', tight ? 'py-1' : 'py-3')}>
        <p className="min-w-0 truncate text-sm font-medium">{setup.name}</p>
        <div className="flex items-center gap-1">
          {canSpeak() && <button onClick={() => setPref('voice', !prefs.voice)} aria-pressed={prefs.voice} aria-label="Voice cues" className="flex h-11 items-center gap-1.5 rounded-xl px-3 text-xs text-fg-muted hover:text-fg">{prefs.voice ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}Voice</button>}
          <button onClick={() => setPref('beeps', !prefs.beeps)} aria-pressed={prefs.beeps} aria-label="Beeps" className={clsx('flex h-11 items-center rounded-xl px-3 text-xs hover:text-fg', prefs.beeps ? 'text-fg-muted' : 'text-fg-dim line-through')}>Beeps</button>
        </div>
      </div>
      <div className="flex flex-col items-center px-4 pb-4 pt-4" role="timer" aria-live="off" aria-label={`${seg.label === WORD[seg.kind] ? WORD[seg.kind] : `${WORD[seg.kind]}, ${seg.label}`}, ${left} seconds left`}>
        <p className="text-sm font-semibold uppercase tracking-wide" style={{ color: COLOR[seg.kind] }}>{paused ? 'Paused' : WORD[seg.kind]}</p>
        <p className={clsx('mt-1 line-clamp-2 text-center font-semibold leading-tight', tight ? 'text-[18px]' : 'min-h-[2.6rem] text-[21px]')}>{seg.kind === 'work' || seg.kind === 'cooldown' ? seg.label : seg.next ? `Next: ${seg.next}` : 'Last one done'}</p>
        <div className="mt-3">
          <Ring value={leftMs / 1000} max={seg.secs} size={ring} stroke={14} color={COLOR[seg.kind]}>
            <div className="text-center"><p className={clsx('score leading-none tabular-nums', tight ? 'text-[56px]' : 'text-[76px]')}>{left >= 60 ? fmt(left) : left}</p>
              {seg.rounds > 0 && <p className="mt-1 text-xs text-fg-dim">{setup.kind === 'flow' ? 'Pose' : 'Round'} {seg.round} of {seg.rounds}</p>}</div>
          </Ring>
        </div>
        <p className="mt-3 text-xs text-fg-dim">{fmt(remaining)} left of {fmt(total)}</p>
        <div className="mt-4 flex items-center gap-3">
          <button className={ctl} onClick={() => jump(-1)} disabled={run.i === 0} aria-label="Previous"><ChevronLeft className="h-6 w-6" /></button>
          <button onClick={togglePause} aria-label={paused ? 'Resume' : 'Pause'} className={clsx(tight ? 'h-16 w-16' : 'h-20 w-20', 'flex items-center justify-center rounded-full bg-lime text-ink-950 shadow-lg transition active:scale-95')}>{paused ? <Play className="ml-1 h-9 w-9" /> : <Pause className="h-9 w-9" />}</button>
          <button className={ctl} onClick={() => jump(1)} aria-label="Skip"><ChevronRight className="h-6 w-6" /></button>
        </div>
        <Button variant="ghost" size="sm" className="mt-2" onClick={stop} icon={<Square className="h-3.5 w-3.5" />}>Stop</Button>
      </div>
    </Card></div>
  )
}

const BLANK: TimerSetup = { id: '', name: '', kind: 'intervals', prep: 10, work: 40, rest: 20, rounds: 8, moves: [], sets: 1, setRest: 60, cooldown: 0 }

function Editor({ start, onSave, onClose }: { start: TimerSetup; onSave: (t: TimerSetup) => void; onClose: () => void }) {
  const [t, setT] = useState<TimerSetup>({ ...start, times: undefined })
  const [moves, setMoves] = useState(start.moves.join('\n'))
  const num = (k: keyof TimerSetup) => ({ value: String(t[k] ?? ''), inputMode: 'numeric' as const, onChange: (e: React.ChangeEvent<HTMLInputElement>) => setT({ ...t, [k]: +e.target.value.replace(/\D/g, '') || 0 }) })
  const result = clean({ ...t, moves: moves.split('\n') })
  return (
    <Modal open onClose={onClose} title={start.id ? 'Edit timer' : 'New timer'}>
      <div className="space-y-4">
        <div><Label htmlFor="tn">Name</Label><Input id="tn" value={t.name} maxLength={40} placeholder="e.g. Leg day finisher" onChange={e => setT({ ...t, name: e.target.value })} /></div>
        <div><Label>Type</Label><Segmented size="sm" options={[['intervals', 'Work and rest'], ['flow', 'Yoga or stretch flow']] as const} value={t.kind} onChange={v => setT({ ...t, kind: v })} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><Label htmlFor="tw">{t.kind === 'flow' ? 'Each pose' : 'Work'}</Label><Input id="tw" {...num('work')} suffix="sec" /></div>
          {t.kind === 'intervals' && <div><Label htmlFor="tr">Rest</Label><Input id="tr" {...num('rest')} suffix="sec" /></div>}
          {t.kind === 'intervals' && <div><Label htmlFor="tro">Rounds</Label><Input id="tro" {...num('rounds')} /></div>}
          {t.kind === 'intervals' && <div><Label htmlFor="ts">Sets</Label><Input id="ts" {...num('sets')} /></div>}
          {t.kind === 'intervals' && (t.sets ?? 1) > 1 && <div><Label htmlFor="tsr">Rest between sets</Label><Input id="tsr" {...num('setRest')} suffix="sec" /></div>}
          <div><Label htmlFor="tp">Get ready</Label><Input id="tp" {...num('prep')} suffix="sec" /></div>
        </div>
        <div><Label htmlFor="tm" hint="Optional, one per line">{t.kind === 'flow' ? 'Poses' : 'Moves'}</Label>
          <textarea id="tm" rows={4} value={moves} onChange={e => setMoves(e.target.value)} placeholder={t.kind === 'flow' ? "Downward dog\nChild's pose" : 'Burpees\nSquats'}
            className="w-full rounded-xl border border-line bg-ink-900 px-3.5 py-2.5 text-base text-fg placeholder:text-fg-dim focus:border-lime/60 focus:outline-none sm:text-sm" />
          <p className="mt-1 text-xs text-fg-dim">{t.kind === 'flow' ? 'Each pose is read out when it starts.' : 'Rounds go through the moves in order, and each one is read out.'}</p></div>
        <p className="text-sm text-fg-muted">{t.kind === 'flow' && result.moves.length === 0 ? 'Add at least one pose.' : `Total: ${fmt(totalSecs(segments(result)))}`}</p>
        <div className="flex gap-2">
          <Button onClick={() => onSave({ ...result, id: start.id || `c${Date.now()}`, name: t.name.trim() || 'My timer' })} disabled={t.kind === 'flow' && result.moves.length === 0}>Save timer</Button>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </Modal>
  )
}

export default function Timer() {
  const [mine, setMine] = useState<TimerSetup[]>(() => load(SAVED_KEY, []))
  const [running, setRunning] = useState<TimerSetup | null>(null)
  const [editing, setEditing] = useState<TimerSetup | null>(null)
  const persist = (list: TimerSetup[]) => { setMine(list); store(SAVED_KEY, list) }
  const begin = (t: TimerSetup) => { unlockCues(); setRunning(t); window.scrollTo({ top: 0 }) }

  const row = (t: TimerSetup, own: boolean) => (
    <li key={t.id} className="flex items-center gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-[15px] font-medium">{t.name}{t.kind === 'flow' && <Badge tone="sky">Flow</Badge>}</p>
        <p className="mt-0.5 text-xs text-fg-dim">{summary(t)}</p>
      </div>
      {own ? <>
        <button onClick={() => setEditing(t)} aria-label={`Edit ${t.name}`} className="flex h-11 w-11 items-center justify-center rounded-xl text-fg-muted hover:text-fg"><Pencil className="h-4 w-4" /></button>
        <button onClick={() => persist(mine.filter(x => x.id !== t.id))} aria-label={`Delete ${t.name}`} className="flex h-11 w-11 items-center justify-center rounded-xl text-fg-muted hover:text-coral"><Trash2 className="h-4 w-4" /></button>
      </> : <button onClick={() => setEditing({ ...t, id: '', name: `${t.name} (mine)` })} aria-label={`Customise ${t.name}`} className="flex h-11 w-11 items-center justify-center rounded-xl text-fg-muted hover:text-fg"><Pencil className="h-4 w-4" /></button>}
      <Button size="sm" onClick={() => begin(t)} aria-label={`Start ${t.name}`} icon={<Play className="h-3.5 w-3.5" />}>Start</Button>
    </li>
  )

  return (
    <div className="mx-auto max-w-2xl">
      {!running && <PageHeader title="Interval timer" subtitle="HIIT, Tabata, circuits and yoga flows, with spoken cues. Your screen stays on while it runs." />}
      {running ? <Runner key={running.id} setup={running} onExit={() => setRunning(null)} /> : (
        <div className="space-y-5">
          <Card>
            <CardHeader title="Ready-made" subtitle="Tap the pencil to make your own version" />
            <ul className="divide-y divide-line-soft">{PRESETS.map(t => row(t, false))}</ul>
          </Card>
          <Card>
            <CardHeader title="My timers" action={<Button size="sm" variant="secondary" onClick={() => setEditing({ ...BLANK })} icon={<Plus className="h-3.5 w-3.5" />}>New timer</Button>} />
            {mine.length ? <ul className="divide-y divide-line-soft">{mine.map(t => row(t, true))}</ul>
              : <p className="px-5 pb-5 text-sm text-fg-muted">Make a timer with your own times and moves. It's kept on this device.</p>}
          </Card>
          {!canSpeak() && <p className="text-center text-xs text-fg-dim">This browser can't speak, so you'll hear beeps instead.</p>}
          <SwitchRow />
        </div>
      )}
      {editing && <Editor start={editing} onClose={() => setEditing(null)} onSave={t => { persist(mine.some(x => x.id === t.id) ? mine.map(x => (x.id === t.id ? t : x)) : [t, ...mine].slice(0, 12)); setEditing(null) }} />}
    </div>
  )
}

/** Voice on or off before starting, so the first cue isn't a surprise in a quiet room. */
function SwitchRow() {
  const [prefs, setPrefs] = useState(() => load(PREFS_KEY, { voice: true, beeps: true }))
  const set = (k: 'voice' | 'beeps', v: boolean) => { const n = { ...prefs, [k]: v }; setPrefs(n); store(PREFS_KEY, n) }
  return (
    <Card className="divide-y divide-line-soft">
      {canSpeak() && <div className="flex items-center justify-between gap-3 px-5 py-3"><span className="text-sm">Spoken cues</span><Switch checked={prefs.voice} onChange={v => set('voice', v)} label="Spoken cues" /></div>}
      <div className="flex items-center justify-between gap-3 px-5 py-3"><span className="text-sm">Beeps for the last 3 seconds</span><Switch checked={prefs.beeps} onChange={v => set('beeps', v)} label="Beeps" /></div>
    </Card>
  )
}
