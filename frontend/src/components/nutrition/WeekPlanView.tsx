import clsx from 'clsx'
import { CalendarDays, ChefHat, Dumbbell, Info, Moon, ShoppingBasket, Snowflake, Sparkles, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Badge, Button, Card, CardHeader, EmptyState, MacroRow, Notice } from '../ui'
import { useToast } from '../../context/ToastContext'
import { dietApi } from '../../services/fitai'
import type { DietPlan, WeekPlan } from '../../types'
import { shortDate } from '../../utils/format'
import { GroceryList } from './GroceryList'
import { MealCard } from './MealCard'

/** Which day tab to open: today if it's in the week, otherwise the first day. */
function startDay(w: WeekPlan) {
  const today = new Date().toLocaleDateString('en-CA')
  const i = w.days.findIndex(d => d.date === today)
  return i < 0 ? 0 : i
}

export function PrepGuide({ week }: { week: WeekPlan }) {
  const batches = week.prep.filter(b => b.cook.length || b.fresh.length)
  return (
    <Card id="prep-guide">
      <CardHeader title="Meal prep guide" subtitle={week.style === 'prep' ? 'Two cooking sessions cover the whole week. Amounts are as eaten.' : 'Foods that turn up on two or more days. Amounts are as eaten.'} icon={<ChefHat className="h-4 w-4" />} />
      <div className="space-y-5 p-5">
        {batches.length === 0 && <p className="text-sm text-fg-muted">Nothing repeats enough this week to cook ahead. Choose Meal prep to get a week built around two batch cooks.</p>}
        {batches.map(b => (
          <section key={b.cook_on} aria-label={`Cook ${b.cook_day}`}>
            <h3 className="text-[15px] font-semibold">Cook {b.cook_day === 'Today' ? 'today' : `on ${b.cook_day}`}<span className="ml-2 text-xs font-normal text-fg-dim">for {b.covers.join(', ')}</span></h3>
            {b.cook.length > 0 && (
              <ul className="mt-2 divide-y divide-line-soft rounded-xl border border-line-soft">
                {b.cook.map(r => (
                  <li key={r.key} className="px-3 py-2.5 text-sm">
                    <div className="flex items-baseline justify-between gap-3"><span className="font-medium">{r.name}</span><span className="shrink-0 tabular-nums text-fg-muted">{r.grams} g</span></div>
                    <p className="mt-0.5 text-xs text-fg-dim">For {r.days.join(', ')}{r.note ? `. ${r.note}` : ''}</p>
                  </li>
                ))}
              </ul>
            )}
            {b.fresh.length > 0 && (
              <p className="mt-2 text-xs leading-relaxed text-fg-muted"><span className="font-medium text-fg">Make fresh each day:</span> {b.fresh.map(r => r.name).join(', ')}</p>
            )}
          </section>
        ))}
        <div className="flex gap-2.5 rounded-xl border border-line-soft bg-ink-900/70 p-3.5"><Snowflake className="mt-0.5 h-4 w-4 shrink-0 text-sky" /><p className="text-xs leading-relaxed text-fg-muted">{week.safety}</p></div>
      </div>
    </Card>
  )
}

/** A week of meal plans: day tabs, each day's meals, the prep guide and one grocery list. */
export function WeekPlanView({ week, onChange, onMake, making }: { week: WeekPlan | null; onChange: (w: WeekPlan | null) => void; onMake: () => void; making: boolean }) {
  const toast = useToast()
  const [day, setDay] = useState(0)
  const [busy, setBusy] = useState<string | null>(null)
  const [groceryOpen, setGroceryOpen] = useState(false)
  useEffect(() => { if (week) setDay(startDay(week)) }, [week?.id])  // eslint-disable-line react-hooks/exhaustive-deps

  if (!week) return <EmptyState icon={<CalendarDays className="h-5 w-5" />} title="No week plan yet" art="diet-hero" text="Get seven days of meals, each fitted to that day's targets, with a prep guide and one grocery list." action={<Button onClick={onMake} loading={making} icon={<Sparkles className="h-4 w-4" />}>Make my week</Button>} />

  const d = week.days[Math.min(day, week.days.length - 1)]
  const plan = d.plan, tot = plan.totals, tg = plan.targets
  const act = async (key: string, fn: () => Promise<DietPlan>, ok?: string) => {
    setBusy(key)
    try { await fn(); onChange(await dietApi.getWeek(week.id)); if (ok) toast('success', ok) } catch (e) { toast('error', 'Action failed', (e as Error).message) } finally { setBusy(null) }
  }
  const remove = async () => {
    setBusy('del')
    try { await dietApi.removeWeek(week.id); onChange(null); toast('success', 'Week plan deleted') } catch (e) { toast('error', 'Delete failed', (e as Error).message) } finally { setBusy(null) }
  }

  return (
    <div className="space-y-5">
      {groceryOpen && <GroceryList open onClose={() => setGroceryOpen(false)} weekId={week.id} />}
      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-[26px] font-extrabold uppercase leading-none">{week.style === 'prep' ? 'Meal prep week' : 'Week of meals'}</h2>
            <p className="mt-1.5 text-xs text-fg-dim">{shortDate(week.days[0].date)} to {shortDate(week.days[week.days.length - 1].date)}, about {week.average_calories} kcal a day, {week.dishes} different dishes</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setGroceryOpen(true)} icon={<ShoppingBasket className="h-4 w-4" />}>Week grocery list</Button>
            <Button variant="ghost" onClick={remove} loading={busy === 'del'} aria-label="Delete week plan" icon={<Trash2 className="h-4 w-4" />} />
          </div>
        </div>
        <div role="tablist" aria-label="Days" className="mt-4 flex gap-1">
          {week.days.map((x, i) => (
            <button key={x.date} role="tab" aria-selected={i === day} onClick={() => setDay(i)}
              className={clsx('flex min-h-14 min-w-0 flex-1 basis-0 flex-col items-center justify-center rounded-xl border px-0.5 py-1.5 text-xs transition',
                i === day ? 'border-lime bg-lime text-ink-950' : 'border-line bg-ink-900 text-fg-muted hover:text-fg')}>
              <span className="font-semibold">{x.weekday}</span>
              <span className="tabular-nums">{+x.date.slice(8)}</span>
              {x.day_type && <span className="sr-only">{x.day_type} day</span>}
            </button>
          ))}
        </div>
      </Card>

      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-[17px] font-semibold">{d.weekday}, {shortDate(d.date)}</h3>
          {d.day_type === 'training' && <Badge tone="lime"><Dumbbell className="h-3 w-3" />Training day</Badge>}
          {d.day_type === 'rest' && <Badge tone="neutral"><Moon className="h-3 w-3" />Rest day</Badge>}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <MacroRow label="Calories" value={tot.calories} target={tg.calorie_target} unit=" kcal" color="rgb(var(--fg))" />
          <MacroRow label="Protein" value={tot.protein_g} target={tg.protein_g} color="rgb(var(--lime))" />
          <MacroRow label="Carbohydrates" value={tot.carbs_g} target={tg.carbs_g} color="rgb(var(--sky))" />
          <MacroRow label="Fat" value={tot.fat_g} target={tg.fat_g} color="rgb(var(--amber))" />
        </div>
        {plan.coach_note && <div className="mt-4"><Notice tone="warn" icon={<Info className="h-4 w-4" />}>{plan.coach_note}</Notice></div>}
      </Card>

      <div className="space-y-4">
        {plan.meals.map(m => (
          <MealCard key={`${plan.id}-${m.slot}-${m.name}`} meal={m} busy={busy}
            onRegenerate={() => act(`regen${m.slot}`, () => dietApi.regenerateMeal(plan.id, m.slot), 'Meal regenerated')}
            onSwap={i => act(`swap${m.slot}-${i}`, () => dietApi.replaceItem(plan.id, m.slot, i), 'Food replaced')}
            onComplete={() => act(`done${m.slot}`, () => dietApi.completeMeal(plan.id, m.slot, !m.completed), m.completed ? undefined : 'Logged to your nutrition tracker')} />
        ))}
      </div>

      <PrepGuide week={week} />
    </div>
  )
}
