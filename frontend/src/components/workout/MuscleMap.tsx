import clsx from 'clsx'
import { Activity } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Card, CardHeader, Segmented, Skeleton } from '../ui'
import { workoutApi } from '../../services/fitai'
import type { MuscleInfo, MuscleMapData } from '../../types'
import { cap } from '../../utils/format'

/* A simple front and back figure, drawn for FitAI. Left-side shapes are mirrored for the right side. */
const HEAD = 'M60 8 C68 8 72 15 72 22 C72 30 67 36 60 36 C53 36 48 30 48 22 C48 15 52 8 60 8 Z'
const TORSO = 'M38 46 Q60 40 82 46 Q86 60 82 76 L78 112 Q60 118 42 112 L38 76 Q34 60 38 46 Z'
const PELVIS = 'M42 110 Q60 116 78 110 L80 132 Q70 140 60 135 Q50 140 40 132 Z'
const LIMBS = [
  'M54 34 L66 34 L67 44 L53 44 Z', 'M38 46 Q28 48 26 60 L22 96 Q26 100 31 98 L37 70 Z', 'M22 97 L18 130 Q21 134 25 133 L31 99 Z',
  'M17 132 Q21 130 25 133 L24 143 Q20 146 17 142 Z', 'M41 128 Q37 152 40 184 Q46 189 54 185 Q58 160 60 134 Z',
  'M41 187 Q39 210 43 233 L51 233 Q55 210 54 187 Z', 'M42 232 L52 232 Q55 238 51 240 L41 240 Q39 236 42 232 Z',
]
const DELT = 'M38 47 Q29 48 27 60 Q32 63 39 58 Z'
const UPPER_ARM = 'M28 65 Q34 64 36 70 L32 90 Q27 92 25 88 Z'
const SIDES: Record<'front' | 'back', { paired: [string, string][]; centre: [string, string][] }> = {
  front: {
    paired: [['shoulders', DELT], ['chest', 'M42 52 Q51 47 59 51 L59 68 Q50 72 43 66 Q39 59 42 52 Z'], ['biceps', UPPER_ARM],
      ['quads', 'M43 134 Q40 156 42 178 Q47 182 53 180 Q57 158 58 140 Z']],
    centre: [['core', 'M51 74 Q60 71 69 74 L68 109 Q60 114 52 109 Z']],
  },
  back: {
    paired: [['shoulders', DELT], ['triceps', UPPER_ARM], ['glutes', 'M42 114 Q51 110 59 115 L59 132 Q50 138 41 130 Z'],
      ['hamstrings', 'M43 140 Q40 158 42 178 Q47 182 53 180 Q57 160 58 142 Z'], ['calves', 'M44 192 Q48 189 52 192 Q54 204 51 216 Q48 220 44 218 Q40 204 44 192 Z']],
    centre: [['back', 'M44 49 Q60 43 76 49 L75 70 Q68 94 60 99 Q52 94 45 70 Z']],
  },
}

type Mode = 'sets' | 'recovery'
const SET_COLOUR = { none: 'rgb(var(--tint) / 0.13)', low: 'rgb(var(--amber))', good: 'rgb(var(--lime))', high: 'rgb(var(--coral))' }
const REC_COLOUR = { fresh: 'rgb(var(--tint) / 0.13)', recovering: 'rgb(var(--amber))', ready: 'rgb(var(--lime))' }
const STATUS_TEXT = { none: 'Not trained', low: 'Below target', good: 'On target', high: 'Above target' }

function colour(m: MuscleInfo | undefined, mode: Mode) {
  if (!m) return SET_COLOUR.none
  return mode === 'sets' ? SET_COLOUR[m.status] : REC_COLOUR[m.recovery]
}

function when(iso: string) {
  const t = new Date(iso)
  const day = new Date(); day.setHours(0, 0, 0, 0)
  const diff = Math.round((new Date(t).setHours(0, 0, 0, 0) - day.getTime()) / 864e5)
  const time = t.toLocaleTimeString(undefined, { hour: 'numeric', minute: t.getMinutes() ? '2-digit' : undefined })
  return `${diff === 0 ? 'today' : diff === 1 ? 'tomorrow' : t.toLocaleDateString(undefined, { weekday: 'short' })} ${time}`
}

export function recoveryText(m: MuscleInfo) {
  if (m.recovery === 'recovering' && m.ready_at) return `Recovering, ready ${when(m.ready_at)}`
  if (m.recovery === 'ready' && m.last_trained) return `Ready. Last trained ${new Date(m.last_trained + 'T12:00').toLocaleDateString(undefined, { weekday: 'short' })}`
  return 'Rested: not trained in the last 3 weeks'
}

function Figure({ side, byName, mode, picked, onPick }: { side: 'front' | 'back'; byName: Map<string, MuscleInfo>; mode: Mode; picked: string | null; onPick: (m: string) => void }) {
  const s = SIDES[side]
  const part = (name: string, d: string, key: string) => (
    <path key={key} d={d} style={{ fill: colour(byName.get(name), mode) }} onClick={() => onPick(name)}
      className={clsx('cursor-pointer transition-[fill,stroke] duration-300', picked === name ? 'stroke-fg stroke-[1.5]' : 'stroke-transparent')} />
  )
  const half = (mirror: boolean) => (
    <g transform={mirror ? 'translate(120,0) scale(-1,1)' : undefined}>
      {LIMBS.map((d, i) => <path key={i} d={d} className="fill-[rgb(var(--tint)/0.07)]" />)}
      {s.paired.map(([n, d]) => part(n, d, n))}
    </g>
  )
  return (
    <figure className="flex flex-col items-center">
      <svg viewBox="0 0 120 246" className="h-56 w-auto sm:h-64" aria-hidden>
        <path d={HEAD} className="fill-[rgb(var(--tint)/0.07)]" />
        <path d={TORSO} className="fill-[rgb(var(--tint)/0.07)]" />
        <path d={PELVIS} className="fill-[rgb(var(--tint)/0.07)]" />
        {half(false)}{half(true)}
        {s.centre.map(([n, d]) => part(n, d, `c-${n}`))}
      </svg>
      <figcaption className="mt-1 text-[11px] text-fg-dim">{side === 'front' ? 'Front' : 'Back'}</figcaption>
    </figure>
  )
}

function SetBar({ m }: { m: MuscleInfo }) {
  const scale = Math.max(m.target_high * 1.25, m.sets, 1)
  return (
    <div className="relative h-2 w-full overflow-hidden rounded-full bg-[rgb(var(--tint)/0.06)]" aria-hidden>
      <div className="absolute inset-y-0 rounded-full bg-lime/15" style={{ left: `${(m.target_low / scale) * 100}%`, width: `${((m.target_high - m.target_low) / scale) * 100}%` }} />
      <div className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-500" style={{ width: `${(m.sets / scale) * 100}%`, background: SET_COLOUR[m.status] }} />
    </div>
  )
}

/** Sets per muscle over the last 7 days against a weekly target, and how recovered each muscle is. */
export function MuscleMap() {
  const [data, setData] = useState<MuscleMapData | null>(null)
  const [error, setError] = useState(false)
  const [mode, setMode] = useState<Mode>('sets')
  const [picked, setPicked] = useState<string | null>(null)
  useEffect(() => { workoutApi.muscles().then(setData).catch(() => setError(true)) }, [])
  if (error) return null
  if (!data) return <Skeleton className="h-96" />
  const byName = new Map(data.muscles.map(m => [m.muscle, m]))
  const lo = data.muscles[0]?.target_low, hi = data.muscles[0]?.target_high
  const legend = mode === 'sets'
    ? [['Below target', SET_COLOUR.low], ['On target', SET_COLOUR.good], ['Above target', SET_COLOUR.high], ['Not trained', SET_COLOUR.none]]
    : [['Recovering', REC_COLOUR.recovering], ['Ready', REC_COLOUR.ready], ['Rested', REC_COLOUR.fresh]]
  return (
    <Card>
      <CardHeader title="Muscle map" subtitle={`${data.total_sets} sets in the last 7 days`} icon={<Activity className="h-4 w-4" />}
        action={<Segmented size="sm" options={[['sets', 'Sets'], ['recovery', 'Recovery']] as const} value={mode} onChange={setMode} />} />
      <div className="grid grid-cols-1 gap-5 p-5 md:grid-cols-[auto_1fr]">
        <div>
          <div className="flex justify-center gap-2 sm:gap-6">
            <Figure side="front" byName={byName} mode={mode} picked={picked} onPick={setPicked} />
            <Figure side="back" byName={byName} mode={mode} picked={picked} onPick={setPicked} />
          </div>
          <ul className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-[12px] text-fg-muted">
            {legend.map(([l, c]) => <li key={l} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />{l}</li>)}
          </ul>
        </div>
        <div className="min-w-0">
          <p className="mb-3 text-sm text-fg-muted">{data.summary} <span className="text-fg-dim">Weekly target: {lo}–{hi} sets a muscle (the shaded band).</span></p>
          <ul className="space-y-1">
            {data.muscles.map(m => (
              <li key={m.muscle}>
                <button onClick={() => setPicked(p => (p === m.muscle ? null : m.muscle))} aria-pressed={picked === m.muscle}
                  className={clsx('w-full rounded-xl px-3 py-2.5 text-left transition-colors', picked === m.muscle ? 'bg-lime/[0.07] ring-1 ring-lime/40' : 'hover:bg-white/[0.03]')}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-medium">{cap(m.muscle)}</span>
                    <span className="text-[12px] tabular-nums text-fg-muted">{m.sets} {m.sets === 1 ? 'set' : 'sets'}<span className="text-fg-dim">, {STATUS_TEXT[m.status].toLowerCase()}</span></span>
                  </div>
                  <div className="mt-1.5"><SetBar m={m} /></div>
                  <p className={clsx('mt-1.5 text-[12px]', m.recovery === 'recovering' ? 'text-amber' : 'text-fg-dim')}>{recoveryText(m)}</p>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p className="px-5 pb-4 text-[11.5px] leading-relaxed text-fg-dim">
        Each logged set counts once for the main muscle and half for helpers. Targets are a common guide for building muscle, not a rule.
        Recovery is a rule of thumb (about 3 days for big muscles, 2 for small ones); how sore and rested you feel matters more.
      </p>
    </Card>
  )
}
