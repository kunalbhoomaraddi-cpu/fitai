import clsx from 'clsx'
import { useState } from 'react'
import { Check, Database, Minus, Plus } from 'lucide-react'
import { Badge, Meta, Segmented } from '../ui'
import { nutritionApi } from '../../services/fitai'
import type { MealPhotoItem, MealType } from '../../types'
import { MEAL_LABEL } from '../../utils/format'

/** The review step shared by "Snap your meal" and "Say what you ate": tick foods, adjust grams, add. */
export type ReviewRow = MealPhotoItem & { picked: boolean; extra?: boolean }

export const MEAL_OPTIONS = (['breakfast', 'lunch', 'snack', 'dinner'] as const).map(m => [m, MEAL_LABEL[m]] as const)

/** The meal that fits the time of day, so the common case needs no tap. */
export function mealForNow(hour = new Date().getHours()): MealType {
  return hour < 11 ? 'breakfast' : hour < 16 ? 'lunch' : hour < 19 ? 'snack' : 'dinner'
}

const scaled = (it: MealPhotoItem, grams: number) => {
  const k = grams / 100
  return { calories: Math.round(it.per_100g.calories * k), protein_g: +(it.per_100g.protein_g * k).toFixed(1), carbs_g: +(it.per_100g.carbs_g * k).toFixed(1), fat_g: +(it.per_100g.fat_g * k).toFixed(1) }
}

export const toRows = (items: MealPhotoItem[]): ReviewRow[] => items.map(i => ({ ...i, picked: true }))

/** Extra fat on top of a dish (ghee on roti, butter on toast). Photos and descriptions miss it most often;
 *  the dish values themselves already include normal cooking oil, so this is only what's added. */
export const EXTRA_FATS = {
  ghee: { label: 'Ghee', per_100g: { calories: 900, protein_g: 0, carbs_g: 0, fat_g: 100 } },
  oil: { label: 'Oil', per_100g: { calories: 884, protein_g: 0, carbs_g: 0, fat_g: 100 } },
  butter: { label: 'Butter', per_100g: { calories: 717, protein_g: 0.9, carbs_g: 0.1, fat_g: 81 } },
} as const
export type FatKind = keyof typeof EXTRA_FATS
export const FAT_AMOUNTS = [[0, 'None'], [5, '1 tsp'], [10, '2 tsp'], [14, '1 tbsp']] as const

export function extraFatRow(kind: FatKind, grams: number): ReviewRow {
  const f = EXTRA_FATS[kind]
  const amount = FAT_AMOUNTS.find(([g]) => g === grams)?.[1] ?? `${grams} g`
  return { name: `${f.label} (extra)`, seen_as: f.label, grams, portion: amount, per_100g: { ...f.per_100g }, ...scaled({ per_100g: f.per_100g } as MealPhotoItem, grams),
    basis: 'database', source_id: null, servings: [], confidence: 1, picked: true, extra: true }
}

/** Sets (or clears, with 0 g) the one extra-fat row. */
export function withExtraFat(rows: ReviewRow[], kind: FatKind, grams: number): ReviewRow[] {
  const rest = rows.filter(r => !r.extra)
  return grams > 0 ? [...rest, extraFatRow(kind, grams)] : rest
}


export function totalsOf(rows: ReviewRow[]) {
  return rows.filter(r => r.picked).reduce((a, r) => ({ calories: a.calories + r.calories, protein_g: a.protein_g + r.protein_g }), { calories: 0, protein_g: 0 })
}

/** Saves the ticked foods to the log, one entry each. */
export async function addRows(rows: ReviewRow[], date: string, meal: MealType, source: 'meal_photo' | 'voice') {
  for (const r of rows.filter(x => x.picked)) {
    await nutritionApi.add({ eaten_on: date, meal, name: r.name.slice(0, 200), quantity_g: r.grams, calories: r.calories, protein_g: r.protein_g,
      carbs_g: r.carbs_g, fat_g: r.fat_g, source, source_id: r.source_id?.slice(0, 64) ?? null })
  }
}

export function ReviewList({ rows, setRows, meal, setMeal }: { rows: ReviewRow[]; setRows: (f: (rs: ReviewRow[]) => ReviewRow[]) => void; meal: MealType; setMeal: (m: MealType) => void }) {
  const setGrams = (i: number, grams: number) => {
    const g = Math.max(1, Math.min(2000, grams < 10 ? +grams.toFixed(1) : Math.round(grams)))
    setRows(rs => rs.map((r, j) => j !== i ? r : { ...r, grams: g, ...scaled(r, g) }))
  }
  return (<>
    <div><p className="mb-1.5 text-xs font-medium text-fg-muted">Add to</p><Segmented size="sm" options={MEAL_OPTIONS} value={meal} onChange={setMeal} /></div>
    <ul className="space-y-2">
      {rows.map((r, i) => r.extra ? null : (
        <li key={i} className={clsx('rounded-xl border p-3 transition', r.picked ? 'border-line bg-ink-900' : 'border-line-soft opacity-50')}>
          <div className="flex flex-wrap items-start gap-x-3 gap-y-2 sm:flex-nowrap">
            <button role="checkbox" aria-checked={r.picked} aria-label={`Include ${r.name}`} onClick={() => setRows(rs => rs.map((x, j) => j === i ? { ...x, picked: !x.picked } : x))}
              className={clsx('relative mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border before:absolute before:-inset-2.5 before:content-[\'\'] sm:h-5 sm:w-5', r.picked ? 'border-lime bg-lime text-ink-950' : 'border-line-strong')}>{r.picked && <Check className="h-3.5 w-3.5" />}</button>
            <div className="min-w-0 flex-1 basis-[calc(100%-2rem)] sm:basis-auto">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="font-medium">{r.name}</p>
                {r.basis === 'database' ? <Badge tone="moss"><Database className="h-3 w-3" />FitAI database</Badge> : <Badge tone="amber">AI estimate</Badge>}
                {(r.confidence < 0.5 || r.check_amount) && <Badge tone="neutral">Check the amount</Badge>}
              </div>
              <p className="mt-0.5 text-xs text-fg-dim"><Meta items={[r.portion, `${r.calories} kcal`, `P ${r.protein_g}`, `C ${r.carbs_g}`, `F ${r.fat_g}`]} /></p>
            </div>
            <div className="ml-8 flex shrink-0 items-center gap-1 sm:ml-0">
              <button aria-label={`Less ${r.name}`} onClick={() => setGrams(i, r.grams * 0.8)} className="flex h-10 w-10 items-center justify-center rounded-lg border border-line text-fg-muted hover:text-fg sm:h-8 sm:w-8"><Minus className="h-3.5 w-3.5" /></button>
              <label className="sr-only" htmlFor={`g${i}`}>Grams of {r.name}</label>
              <input id={`g${i}`} type="number" inputMode="decimal" min={1} max={2000} value={r.grams} onChange={e => setGrams(i, +e.target.value || 1)}
                className="h-10 w-16 rounded-lg border border-line bg-ink-850 text-center text-base tabular-nums sm:h-8 sm:text-sm" />
              <span className="text-xs text-fg-dim">g</span>
              <button aria-label={`More ${r.name}`} onClick={() => setGrams(i, r.grams * 1.25)} className="flex h-10 w-10 items-center justify-center rounded-lg border border-line text-fg-muted hover:text-fg sm:h-8 sm:w-8"><Plus className="h-3.5 w-3.5" /></button>
            </div>
          </div>
        </li>
      ))}
    </ul>
    <ExtraFat rows={rows} setRows={setRows} />
  </>)
}

function ExtraFat({ rows, setRows }: { rows: ReviewRow[]; setRows: (f: (rs: ReviewRow[]) => ReviewRow[]) => void }) {
  const row = rows.find(r => r.extra)
  const [kind, setKind] = useState<FatKind>(() => (Object.keys(EXTRA_FATS) as FatKind[]).find(k => row?.seen_as === EXTRA_FATS[k].label) ?? 'ghee')
  const grams = row?.grams ?? 0
  return (
    <div className="rounded-xl border border-line-soft bg-ink-900/60 p-3">
      <p className="text-sm font-medium text-fg">Anything extra on top?</p>
      <p className="mt-0.5 text-xs text-fg-dim">Ghee on roti, butter on toast, an extra tadka. Photos often miss it; normal cooking oil is already counted.</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Segmented size="sm" options={(Object.keys(EXTRA_FATS) as FatKind[]).map(k => [k, EXTRA_FATS[k].label] as const)} value={kind}
          onChange={k => { setKind(k); setRows(rs => withExtraFat(rs, k, grams)) }} />
        <Segmented size="sm" options={FAT_AMOUNTS} value={grams as (typeof FAT_AMOUNTS)[number][0]} onChange={g => setRows(rs => withExtraFat(rs, kind, g))} />
      </div>
      {row && <p className="mt-2 text-xs text-fg-muted">Adds {row.calories} kcal and {row.fat_g} g fat.</p>}
    </div>
  )
}
