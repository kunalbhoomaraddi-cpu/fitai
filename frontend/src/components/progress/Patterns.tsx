import clsx from 'clsx'
import { AlertCircle, CheckCircle2, Lightbulb, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Card, CardHeader, Segmented, Skeleton } from '../ui'
import { progressApi } from '../../services/fitai'
import type { Pattern, PatternsResult } from '../../types'

const TONE = {
  watch: { icon: AlertCircle, ring: 'border-amber/30 bg-amber/[0.05]', text: 'text-amber', label: 'Worth a look' },
  info: { icon: Lightbulb, ring: 'border-sky/25 bg-sky/[0.04]', text: 'text-sky', label: 'Good to know' },
  good: { icon: CheckCircle2, ring: 'border-lime/25 bg-lime/[0.04]', text: 'text-lime', label: 'Going well' },
}

function fmt(v: number, unit: string) {
  if (unit === '%') return `${Math.round(v)}%`
  return `${v.toLocaleString()} ${unit}`
}

function PatternCard({ p }: { p: Pattern }) {
  const t = TONE[p.tone]
  const I = t.icon
  const max = Math.max(...p.compare.map(c => c.value), 1)
  return (
    <li className={clsx('rounded-2xl border p-4', t.ring)}>
      <p className={clsx('flex items-center gap-1.5 text-[12px] font-medium', t.text)}><I className="h-3.5 w-3.5" aria-hidden />{t.label}</p>
      <h3 className="mt-1 text-[15px] font-semibold">{p.title}</h3>
      <p className="mt-1 text-[13.5px] leading-relaxed text-fg-muted">{p.text}</p>
      <dl className="mt-3 space-y-2">
        {p.compare.map((c, i) => (
          <div key={c.label}>
            <div className="flex items-baseline justify-between gap-3 text-[12.5px]"><dt className="text-fg-muted">{c.label}</dt><dd className="tabular-nums text-fg">{fmt(c.value, p.unit)}</dd></div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[rgb(var(--tint)/0.06)]" aria-hidden>
              <div className={clsx('h-full rounded-full', i !== p.focus ? 'bg-fg/40' : p.tone === 'watch' ? 'bg-amber' : p.tone === 'good' ? 'bg-lime' : 'bg-sky')} style={{ width: `${(c.value / max) * 100}%` }} />
            </div>
          </div>
        ))}
      </dl>
      {p.tip && <p className="mt-3 border-t border-line-soft pt-3 text-[13px] text-fg"><span className="font-medium">Try: </span>{p.tip}</p>}
    </li>
  )
}

/** What your own logs show side by side: workout vs rest days, weekends, losing weeks, missed days, sleep, breakfast. */
export function Patterns() {
  const [weeks, setWeeks] = useState<4 | 8 | 12>(8)
  const [r, setR] = useState<PatternsResult | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => { setR(null); progressApi.patterns(weeks).then(setR).catch(() => setError(true)) }, [weeks])
  if (error) return null
  return (
    <Card id="patterns">
      <CardHeader title="Your patterns" subtitle={r ? `From ${r.logged_days} days of food logs and ${r.workouts} workouts` : 'Reading your logs'} icon={<Sparkles className="h-4 w-4" />}
        action={<Segmented size="sm" options={[[4, '4W'], [8, '8W'], [12, '12W']] as const} value={weeks} onChange={setWeeks} />} />
      <div className="p-5 pt-3">
        {!r ? <Skeleton className="h-40" /> : r.patterns.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line p-4 text-sm text-fg-muted">
            <p className="font-medium text-fg">No patterns yet</p>
            <p className="mt-1">Patterns appear once there's enough to compare. Still needed: {r.needs.join('; ')}.</p>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">{r.patterns.map(p => <PatternCard key={p.key} p={p} />)}</ul>
        )}
        {r && <p className="mt-3 text-[11.5px] text-fg-dim">{r.note} Days with no food logged are left out.</p>}
      </div>
    </Card>
  )
}
