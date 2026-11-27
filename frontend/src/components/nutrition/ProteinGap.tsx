import { Beef, Plus } from 'lucide-react'
import { useState } from 'react'
import { Button, Card, CardHeader } from '../ui'
import { useToast } from '../../context/ToastContext'
import { useAsync } from '../../hooks/useAsync'
import { nutritionApi } from '../../services/fitai'
import type { GapOption, MealType } from '../../types'
import { MEAL_LABEL } from '../../utils/format'
import { mealForNow } from './FoodReview'

/** "Fill my gap": everyday foods that cover today's remaining protein, one tap to log. */
export function ProteinGap({ date, refreshKey, onAdded }: { date: string; refreshKey: string; onAdded: () => void }) {
  const toast = useToast()
  const q = useAsync(() => nutritionApi.gap(date), [date, refreshKey])
  const [busy, setBusy] = useState<number | null>(null)
  const g = q.data
  if (!g || (g.status !== 'suggest' && g.status !== 'partial') || g.options.length === 0) return null
  const meal: MealType = mealForNow()
  const add = async (o: GapOption, i: number) => {
    setBusy(i)
    try {
      for (const it of o.items) {
        await nutritionApi.add({ eaten_on: date, meal, name: it.name.slice(0, 200), quantity_g: it.grams, calories: it.calories,
          protein_g: it.protein_g, carbs_g: it.carbs_g, fat_g: it.fat_g, source: 'reference', source_id: it.key })
      }
      toast('success', `Added to ${MEAL_LABEL[meal].toLowerCase()}`, `+${Math.round(o.protein_g)} g protein`)
      onAdded()
    } catch (e) { toast('error', 'Couldn\'t add', (e as Error).message) } finally { setBusy(null) }
  }
  return (
    <Card>
      <CardHeader title="Fill your protein gap" icon={<Beef className="h-4 w-4" />}
        subtitle={`${Math.round(g.protein_gap)} g protein to go, ${g.kcal_left.toLocaleString()} kcal left`} />
      <div className="space-y-2 px-4 pb-4 sm:px-5">
        {g.options.map((o, i) => (
          <div key={i} className="flex items-center gap-3 rounded-xl border border-line bg-ink-900 p-3">
            <div className="min-w-0 flex-1">
              <p className="text-[15px] leading-snug text-fg sm:text-sm">{o.items.map(it => it.label).join(' + ')}</p>
              <p className="mt-0.5 text-xs text-fg-dim">
                <span className="font-medium text-lime">+{Math.round(o.protein_g)} g protein</span>, {o.calories} kcal
                {!o.within_calories && <span className="text-amber"> ({o.calories - g.kcal_left} kcal over)</span>}
              </p>
            </div>
            <Button size="sm" variant="secondary" loading={busy === i} disabled={busy != null} onClick={() => add(o, i)}
              icon={<Plus className="h-3.5 w-3.5" />} aria-label={`Add ${o.items.map(it => it.label).join(' and ')}`}>Add</Button>
          </div>
        ))}
        <p className="px-1 pt-1 text-xs text-fg-dim">{g.note} Adds to {MEAL_LABEL[meal].toLowerCase()}.</p>
      </div>
    </Card>
  )
}

