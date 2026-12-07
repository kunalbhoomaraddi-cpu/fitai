import { ArrowLeft, Printer } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { progressApi } from '../../services/fitai'
import type { ProgressReport, Units } from '../../types'
import { DIET_LABEL, fmtHeight, fmtLength, fmtWeight, GOAL_LABEL, liftShow, weightUnit } from '../../utils/format'

/* A report meant for paper: fixed dark-on-white colours (not the app theme), so it prints the same for everyone. */

const day = (iso: string) => new Date(iso + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
const signed = (v: number, s: string) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${s}`

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-7 break-inside-avoid">
      <h2 className="border-b border-neutral-300 pb-1.5 font-sans text-[15px] font-semibold normal-case tracking-normal text-neutral-900">{title}</h2>
      <div className="mt-3 text-[13.5px] leading-relaxed text-neutral-800">{children}</div>
    </section>
  )
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg border border-neutral-300 px-3 py-2.5">
      <p className="text-[11.5px] text-neutral-600">{label}</p>
      <p className="mt-0.5 text-[19px] font-semibold tabular-nums text-neutral-950">{value}</p>
      {sub && <p className="text-[11.5px] text-neutral-600">{sub}</p>}
    </div>
  )
}

function Table({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto">
      {/* Fits a phone without sideways scrolling: tighter cells and smaller text below 640 px, the first column wraps. */}
      <table className="w-full border-collapse text-left text-[12px] sm:min-w-[420px] sm:text-[13px]">
        <thead><tr>{head.map((h, i) => <th key={h} className={`border-b border-neutral-300 py-1.5 pr-2 font-medium text-neutral-600 sm:pr-3 ${i ? 'whitespace-nowrap text-right' : ''}`}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={`border-b border-neutral-200 py-1.5 pr-2 tabular-nums sm:pr-3 ${j ? 'whitespace-nowrap text-right' : ''}`}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

/** Weight over the period as a plain line, drawn here so it prints sharply on any printer. */
function WeightLine({ points, units }: { points: { date: string; kg: number }[]; units: Units }) {
  if (points.length < 2) return null
  const v = points.map(p => (units === 'imperial' ? p.kg / 0.45359237 : p.kg))
  const lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1
  const t0 = Date.parse(points[0].date), t1 = Date.parse(points[points.length - 1].date), tspan = t1 - t0 || 1
  const xy = points.map((p, i) => [40 + ((Date.parse(p.date) - t0) / tspan) * 550, 10 + (1 - (v[i] - lo) / span) * 120])
  const u = weightUnit(units)
  return (
    <svg viewBox="0 0 600 160" className="mt-3 w-full" role="img" aria-label={`Weight from ${v[0].toFixed(1)} to ${v[v.length - 1].toFixed(1)} ${u}`}>
      <line x1="40" y1="130" x2="590" y2="130" stroke="#d4d4d4" />
      <text x="0" y="14" fontSize="11" fill="#525252">{hi.toFixed(1)}</text>
      <text x="0" y="130" fontSize="11" fill="#525252">{lo.toFixed(1)}</text>
      <text x="40" y="150" fontSize="11" fill="#525252">{day(points[0].date)}</text>
      <text x="590" y="150" fontSize="11" fill="#525252" textAnchor="end">{day(points[points.length - 1].date)}</text>
      <polyline points={xy.map(p => p.join(',')).join(' ')} fill="none" stroke="#171717" strokeWidth="2" strokeLinejoin="round" />
      {xy.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.2" fill="#171717" />)}
    </svg>
  )
}

export default function Report() {
  const nav = useNavigate()
  const { units } = useAuth()
  const [weeks, setWeeks] = useState<4 | 8 | 12>(4)
  const [r, setR] = useState<ProgressReport | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { setR(null); setError(null); progressApi.report(weeks).then(setR).catch(e => setError((e as Error).message)) }, [weeks])
  useEffect(() => { document.title = 'FitAI progress report'; return () => { document.title = 'FitAI' } }, [])
  const w = (kg: number | null | undefined, d = 1) => fmtWeight(kg, units, d)
  const lift = (x: ProgressReport['training']['lifts'][number], v: number) => (x.kind === 'weighted' ? `${liftShow(v, units)} ${weightUnit(units)}` : `${Math.round(v)} ${x.unit}`)

  return (
    <div className="min-h-screen bg-neutral-200 pb-10 print:bg-white print:pb-0">
      <div className="sticky top-0 z-10 border-b border-neutral-300 bg-white px-4 py-3 print:hidden" style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
        <div className="mx-auto flex max-w-[820px] flex-wrap items-center gap-3">
          <button onClick={() => nav(-1)} aria-label="Back" className="flex h-11 w-11 items-center justify-center rounded-xl text-neutral-700 hover:bg-neutral-100"><ArrowLeft className="h-5 w-5" /></button>
          <div role="radiogroup" aria-label="Period" className="inline-flex rounded-xl border border-neutral-300 bg-neutral-100 p-1">
            {([4, 8, 12] as const).map(n => (
              <button key={n} role="radio" aria-checked={weeks === n} onClick={() => setWeeks(n)}
                className={`h-9 rounded-lg px-3 text-[13px] font-medium ${weeks === n ? 'bg-white text-neutral-950 shadow-sm' : 'text-neutral-600'}`}>{n} weeks</button>
            ))}
          </div>
          <button onClick={() => window.print()} disabled={!r} className="ml-auto flex h-11 items-center gap-2 rounded-xl bg-neutral-900 px-4 text-sm font-semibold text-white disabled:opacity-50">
            <Printer className="h-4 w-4" />Save as PDF
          </button>
        </div>
        <p className="mx-auto mt-2 max-w-[820px] text-[12px] text-neutral-600">In the print window, choose "Save as PDF" to keep a copy or share it with a doctor, dietitian or coach.</p>
      </div>

      <article className="mx-auto mt-4 max-w-[820px] bg-white px-5 py-7 text-neutral-900 shadow-sm sm:mt-6 sm:px-10 sm:py-10 print:mt-0 print:max-w-none print:px-0 print:py-0 print:shadow-none">
        {error && <p className="text-sm text-red-700">{error}</p>}
        {!r && !error && <p className="py-20 text-center text-sm text-neutral-500">Preparing your report…</p>}
        {r && (<>
          <header>
            <p className="text-[12px] font-semibold text-neutral-600">FitAI progress report</p>
            <h1 className="mt-1 font-sans text-[24px] font-bold normal-case leading-tight tracking-normal text-neutral-950">{r.person.name}</h1>
            <p className="mt-1 text-[13.5px] text-neutral-700">{day(r.start)} to {day(r.end)} ({r.weeks} weeks)</p>
            <p className="mt-2 text-[13px] text-neutral-700">
              {[`${r.person.age} years`, r.person.gender && r.person.gender !== 'other' ? r.person.gender : null, fmtHeight(r.person.height_cm, units),
                `Goal: ${(GOAL_LABEL[r.person.goal] ?? r.person.goal).toLowerCase()}`, `Target weight ${w(r.person.target_weight_kg)}`,
                DIET_LABEL[r.person.diet] ?? r.person.diet].filter(Boolean).join(', ')}
            </p>
          </header>

          <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <Stat label="Weight" value={r.weight.last != null ? w(r.weight.last) : 'Not logged'} sub={r.weight.change != null ? `${signed(r.weight.change, w(Math.abs(r.weight.change)))} (weekly averages)` : `${r.weight.weigh_ins} weigh-ins`} />
            <Stat label="Workouts" value={String(r.training.workouts)} sub={`${r.training.per_week} a week`} />
            <Stat label="Average calories" value={r.food.calories != null ? r.food.calories.toLocaleString() : 'Not logged'} sub={`Target ${r.food.targets.calories.toLocaleString()} kcal`} />
            <Stat label="Average protein" value={r.food.protein_g != null ? `${r.food.protein_g} g` : 'Not logged'} sub={`Target ${r.food.targets.protein_g} g`} />
          </div>

          <Section title="Weight">
            {r.weight.points.length === 0 ? <p>No weigh-ins in this period.</p> : (<>
              <p>{r.weight.weigh_ins} weigh-ins, from {w(r.weight.first)} to {w(r.weight.last)}.{r.weight.change != null && ` Weekly average changed by ${signed(r.weight.change, w(Math.abs(r.weight.change)))}.`}</p>
              <WeightLine points={r.weight.points} units={units} />
              {r.weight.weekly.length > 1 && <Table head={['Week of', 'Average', 'Weigh-ins']} rows={r.weight.weekly.map(x => [day(x.week_start), w(x.avg_weight_kg), x.entries])} />}
            </>)}
          </Section>

          <Section title="Food">
            {r.food.days_logged === 0 ? <p>No food logged in this period.</p> : (<>
              <p>Food logged on {r.food.days_logged} of {r.food.days_total} days. Averages below are for logged days only. Protein target reached (within 10%) on {r.food.protein_days} days; calories within 10% of target on {r.food.calorie_days} days.</p>
              <div className="mt-3"><Table head={['', 'Daily average', 'Target']} rows={[
                ['Calories', `${r.food.calories?.toLocaleString()} kcal`, `${r.food.targets.calories.toLocaleString()} kcal`],
                ['Protein', `${r.food.protein_g} g`, `${r.food.targets.protein_g} g`], ['Carbs', `${r.food.carbs_g} g`, `${r.food.targets.carbs_g} g`], ['Fat', `${r.food.fat_g} g`, `${r.food.targets.fat_g} g`]]} /></div>
            </>)}
          </Section>

          <Section title="Training">
            {r.training.workouts === 0 ? <p>No workouts finished in this period.</p> : (<>
              <p>{r.training.workouts} workouts ({r.training.per_week} a week), {r.training.minutes.toLocaleString()} minutes, {r.training.sets.toLocaleString()} sets
                {r.training.volume_kg > 0 && `, ${Math.round(liftShow(r.training.volume_kg, units)).toLocaleString()} ${weightUnit(units)} lifted in total`}. Warm-up sets are not counted.</p>
              {r.training.lifts.length > 0 && <div className="mt-3"><Table head={['Lift', 'First', 'Latest', 'Best set', 'Records']} rows={r.training.lifts.map(x => [x.name, lift(x, x.first), lift(x, x.last), x.best_label, x.prs])} /></div>}
              {r.training.lifts.some(x => x.kind === 'weighted') && <p className="mt-2 text-[12px] text-neutral-600">Weighted lifts show the estimated one-rep max of the best set (Epley formula).</p>}
            </>)}
          </Section>

          {r.body.length > 0 && (
            <Section title="Body measurements">
              <Table head={['', 'First', 'Latest', 'Change']} rows={r.body.map(x => [x.name, fmtLength(x.first, units), fmtLength(x.last, units), signed(x.change, fmtLength(Math.abs(x.change), units))])} />
            </Section>
          )}

          {r.health.length > 0 && (
            <Section title="Health measures">
              <Table head={['', 'Readings', 'Average', 'Lowest', 'Highest', 'Latest']} rows={r.health.map(x => [x.name + (x.unit ? ` (${x.unit})` : ''), x.readings, x.average, x.low, x.high, x.last])} />
            </Section>
          )}

          {(r.water.days > 0 || r.fasting.fasts > 0) && (
            <Section title="Water and fasting">
              <p>{r.water.days > 0 ? `Water logged on ${r.water.days} days, ${(r.water.average_ml ?? 0).toLocaleString()} ml a day on average.` : 'No water logged.'}{' '}
                {r.fasting.fasts > 0 ? `${r.fasting.fasts} fasts, ${r.fasting.average_hours} hours on average.` : ''}</p>
            </Section>
          )}

          <footer className="mt-8 border-t border-neutral-300 pt-3 text-[11.5px] leading-relaxed text-neutral-600">
            {r.note} Made with FitAI on {day(new Date().toISOString().slice(0, 10))}.
          </footer>
        </>)}
      </article>
    </div>
  )
}
