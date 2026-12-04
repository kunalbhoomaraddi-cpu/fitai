import clsx from 'clsx'
import { GroceryList } from '../../components/nutrition/GroceryList'
import { MealCard } from '../../components/nutrition/MealCard'
import { WeekPlanView } from '../../components/nutrition/WeekPlanView'
import { BookmarkCheck, Bookmark, ChefHat, Clock, History, Info, ShoppingBasket, Sparkles, Trash2, Wand2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { MacroDonut } from '../../components/charts/LazyCharts'
import { Badge, Button, Card, CardHeader, Chip, EmptyState, ErrorState, Input, Label, MacroRow, Meta, Modal, Notice, PageHeader, Segmented, Select, Skeleton } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useAsync } from '../../hooks/useAsync'
import { dietApi, profileApi } from '../../services/fitai'
import type { DietPlan, WeekPlan } from '../../types'
import { DIET_LABEL, shortDate, planTitle } from '../../utils/format'

const RESTRICTIONS = ['dairy', 'gluten', 'nuts', 'peanuts', 'soy', 'eggs', 'seafood']
const MODE_KEY = 'fitai.planMode'
const savedMode = (): 'day' | 'week' => { try { return localStorage.getItem(MODE_KEY) === 'week' ? 'week' : 'day' } catch { return 'day' } }

export default function DietPlanner() {
  const { profile } = useAuth()
  const toast = useToast()
  const targets = useAsync(() => profileApi.targets(), [])
  const latest = useAsync(() => dietApi.latest(), [])
  const [plan, setPlan] = useState<DietPlan | null>(null)
  const [groceryOpen, setGroceryOpen] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [plans, setPlans] = useState<DietPlan[]>([])
  const [form, setForm] = useState({ calories: '', protein: '', carbs: '', fat: '', diet: profile?.diet_preference ?? 'vegetarian', restrictions: profile?.food_restrictions ?? [], meals: 4 as 3 | 4 | 5, budget: 'medium' as 'low' | 'medium' | 'high', prefs: '', useAi: true })

  const [mode, setModeState] = useState<'day' | 'week'>(savedMode)
  const setMode = (m: 'day' | 'week') => { setModeState(m); try { localStorage.setItem(MODE_KEY, m) } catch { /* storage blocked */ } }
  const latestWeek = useAsync(() => dietApi.latestWeek(), [])
  const [week, setWeek] = useState<WeekPlan | null>(null)
  const [weekForm, setWeekForm] = useState({ style: 'variety' as 'variety' | 'prep', start: 'today' as 'today' | 'monday' })
  useEffect(() => { if (latestWeek.data !== undefined) setWeek(latestWeek.data) }, [latestWeek.data])
  useEffect(() => { if (latest.data !== undefined) setPlan(latest.data) }, [latest.data])
  useEffect(() => {
    const t = targets.data
    if (t) setForm(f => ({ ...f, calories: String(t.calories.calorie_target), protein: String(t.macros.protein_g), carbs: String(t.macros.carbs_g), fat: String(t.macros.fat_g) }))
  }, [targets.data])

  const generate = async () => {
    setBusy('gen')
    try {
      const p = await dietApi.generate({ calorie_target: +form.calories || null, protein_g: +form.protein || null, carbs_g: +form.carbs || null, fat_g: +form.fat || null,
        diet_preference: form.diet, food_restrictions: form.restrictions, meals_per_day: form.meals, budget: form.budget, food_preferences: form.prefs || null, use_ai: form.useAi })
      setPlan(p); toast('success', 'Meal plan ready', p.notice || undefined)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (e) { toast('error', 'Generation failed', (e as Error).message) } finally { setBusy(null) }
  }
  const makeWeek = async () => {
    setBusy('week')
    try {
      const w = await dietApi.week({ style: weekForm.style, start: weekForm.start, diet_preference: form.diet, food_restrictions: form.restrictions, meals_per_day: form.meals, budget: form.budget, food_preferences: form.prefs || null })
      setWeek(w); toast('success', 'Week plan ready', `${w.days.length} days, about ${w.average_calories} kcal a day`)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (e) { toast('error', 'Could not make the week', (e as Error).message) } finally { setBusy(null) }
  }
  const act = async (key: string, fn: () => Promise<DietPlan>, ok?: string) => {
    setBusy(key)
    try { setPlan(await fn()); if (ok) toast('success', ok) } catch (e) { toast('error', 'Action failed', (e as Error).message) } finally { setBusy(null) }
  }
  const openHistory = async () => { setHistoryOpen(true); try { setPlans(await dietApi.plans()) } catch { /* shown empty */ } }

  const tot = plan?.totals, tg = plan?.targets
  const eaten = plan?.meals.filter(m => m.completed) ?? []
  const eatenKcal = eaten.reduce((s, m) => s + m.totals.calories, 0)

  return (
    <div>
      <PageHeader title="Meal plan" subtitle={mode === 'day' ? 'A day of meals that fits your calories, protein, diet and budget. Each food shows whether its numbers come from our food database or an AI estimate.' : 'Seven days of meals, each fitted to that day\'s targets, with a meal prep guide and one grocery list for the week.'}
        actions={mode === 'day' ? <Button variant="secondary" onClick={openHistory} icon={<History className="h-4 w-4" />}>Previous plans</Button> : undefined} />
      <div className="mb-5"><Segmented options={[['day', 'One day'], ['week', 'Whole week']] as const} value={mode} onChange={setMode} /></div>
      {plan && groceryOpen && <GroceryList open onClose={() => setGroceryOpen(false)} planId={plan.id} />}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[340px_1fr]">
        <Card id="plan-settings" className={clsx('h-fit xl:sticky xl:top-24', (mode === 'day' ? plan : week) && 'order-last xl:order-none')}>
          <CardHeader title="Plan settings" subtitle="Prefilled from your profile" icon={<Wand2 className="h-4 w-4" />} />
          <div className="space-y-4 p-5">
            {mode === 'week' ? (<>
              <div><Label>Style</Label><Segmented size="sm" options={[['variety', 'Variety'], ['prep', 'Meal prep']] as const} value={weekForm.style} onChange={v => setWeekForm({ ...weekForm, style: v })} />
                <p className="mt-1.5 text-xs leading-relaxed text-fg-dim">{weekForm.style === 'prep' ? 'The same lunch and dinner for days 1 to 3 and days 4 to 7, so you cook twice.' : 'A different menu each day, no dish two days running.'}</p></div>
              <div><Label>Start</Label><Segmented size="sm" options={[['today', 'Today'], ['monday', 'Next Monday']] as const} value={weekForm.start} onChange={v => setWeekForm({ ...weekForm, start: v })} /></div>
              <div><Label>Meals a day</Label><Segmented size="sm" options={[[3, '3'], [4, '4'], [5, '5']] as const} value={form.meals} onChange={v => setForm({ ...form, meals: v })} /></div>
              <p className="text-xs leading-relaxed text-fg-dim">Each day uses that day's calorie and macro targets, so training and rest days can differ.</p>
            </>) : targets.loading ? <Skeleton className="h-24" /> : (
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2"><Label htmlFor="cal">Daily calories</Label><Input id="cal" type="number" value={form.calories} onChange={e => setForm({ ...form, calories: e.target.value })} suffix="kcal" /></div>
                <div><Label htmlFor="p">Protein</Label><Input id="p" type="number" value={form.protein} onChange={e => setForm({ ...form, protein: e.target.value })} suffix="g" /></div>
                <div><Label htmlFor="c">Carbs</Label><Input id="c" type="number" value={form.carbs} onChange={e => setForm({ ...form, carbs: e.target.value })} suffix="g" /></div>
                <div><Label htmlFor="f">Fat</Label><Input id="f" type="number" value={form.fat} onChange={e => setForm({ ...form, fat: e.target.value })} suffix="g" /></div>
                <div><Label>Meals</Label><Segmented size="sm" options={[[3, '3'], [4, '4'], [5, '5']] as const} value={form.meals} onChange={v => setForm({ ...form, meals: v })} /></div>
              </div>
            )}
            <div><Label htmlFor="diet">Dietary preference</Label>
              <Select id="diet" value={form.diet} onChange={e => setForm({ ...form, diet: e.target.value as any })}>{Object.entries(DIET_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></div>
            <div><Label>Restrictions</Label><div className="flex flex-wrap gap-1.5">{RESTRICTIONS.map(r => <Chip key={r} active={form.restrictions.includes(r)} onClick={() => setForm({ ...form, restrictions: form.restrictions.includes(r) ? form.restrictions.filter(x => x !== r) : [...form.restrictions, r] })}>{r}</Chip>)}</div></div>
            <div><Label>Budget</Label><Segmented size="sm" options={[['low', 'Budget'], ['medium', 'Moderate'], ['high', 'Premium']] as const} value={form.budget} onChange={v => setForm({ ...form, budget: v })} /></div>
            <div><Label htmlFor="pref" hint="Optional">Food preferences</Label><Input id="pref" placeholder="e.g. South Indian, paneer, quick meals" value={form.prefs} onChange={e => setForm({ ...form, prefs: e.target.value })} /></div>
            {mode === 'day' && <><label className="flex cursor-pointer items-center justify-between rounded-xl border border-line bg-ink-900 px-3.5 py-3">
              <span className="flex items-center gap-2 text-sm"><Sparkles className="h-4 w-4 text-lime" />Let the AI write the menu</span>
              <input type="checkbox" checked={form.useAi} onChange={e => setForm({ ...form, useAi: e.target.checked })} className="h-4 w-4 accent-lime" />
            </label>
            <p className="text-xs leading-relaxed text-fg-dim">On: the AI writes the menu and estimates its values. Off: FitAI builds it from its food database.</p></>}
            {mode === 'week' ? <Button full size="lg" onClick={makeWeek} loading={busy === 'week'} icon={<Sparkles className="h-4 w-4" />}>{week ? 'Make a new week' : 'Make my week'}</Button> :
            <Button full size="lg" onClick={generate} loading={busy === 'gen'} icon={<Sparkles className="h-4 w-4" />}>{plan ? 'Generate new plan' : 'Generate diet plan'}</Button>}
          </div>
        </Card>

        <div className="min-w-0 space-y-5">
          {mode === 'week' ? (latestWeek.loading ? <><Skeleton className="h-40" /><Skeleton className="h-56" /></> : latestWeek.error ? <ErrorState message={latestWeek.error} onRetry={() => latestWeek.reload()} /> :
            <WeekPlanView week={week} onChange={setWeek} onMake={makeWeek} making={busy === 'week'} />) :
          latest.loading ? <><Skeleton className="h-48" /><Skeleton className="h-56" /><Skeleton className="h-56" /></> :
            latest.error ? <ErrorState message={latest.error} onRetry={() => latest.reload()} /> :
              !plan ? <EmptyState icon={<ChefHat className="h-5 w-5" />} title="No meal plan yet" art="diet-hero" text="Adjust your settings and generate a plan tailored to your targets." action={<Button onClick={generate} loading={busy === 'gen'} icon={<Sparkles className="h-4 w-4" />}>Generate my first plan</Button>} /> : (<>
                {plan.notice && <Notice tone={plan.notice.startsWith('Demo') ? 'demo' : 'warn'} icon={<Info className="h-4 w-4" />}>{plan.notice}</Notice>}
                <Card className="p-5">
                  <div className="flex flex-col gap-6 md:flex-row md:items-center">
                    <MacroDonut protein={tot!.protein_g} carbs={tot!.carbs_g} fat={tot!.fat_g} calories={tot!.calories} size={150} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-[30px] font-extrabold uppercase leading-none">{planTitle(plan.title)}</h2>
                        {plan.is_saved ? <Badge tone="lime"><BookmarkCheck className="h-3 w-3" />Saved</Badge> : null}
                        <Badge tone={plan.generated_by.startsWith('llm') ? 'amber' : 'moss'}>{plan.generated_by.startsWith('llm') ? 'Written by AI' : 'Built from food database'}</Badge>
                      </div>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-fg-dim"><Clock className="h-3 w-3" />Created {shortDate(plan.created_at.slice(0, 10))}, {eaten.length} of {plan.meals.length} meals eaten ({eatenKcal} kcal)</p>
                      <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        <MacroRow label="Calories" value={tot!.calories} target={tg!.calorie_target} unit=" kcal" color="rgb(var(--fg))" />
                        <MacroRow label="Protein" value={tot!.protein_g} target={tg!.protein_g} color="rgb(var(--lime))" />
                        <MacroRow label="Carbohydrates" value={tot!.carbs_g} target={tg!.carbs_g} color="rgb(var(--sky))" />
                        <MacroRow label="Fat" value={tot!.fat_g} target={tg!.fat_g} color="rgb(var(--amber))" />
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 md:flex-col">
                      <Button variant="secondary" onClick={() => setGroceryOpen(true)} icon={<ShoppingBasket className="h-4 w-4" />}>Grocery list</Button>
                      {!plan.is_saved && <Button onClick={() => act('save', () => dietApi.save(plan.id), 'Plan saved')} loading={busy === 'save'} icon={<Bookmark className="h-4 w-4" />}>Save plan</Button>}
                    </div>
                  </div>
                  {plan.coach_note && <div className="mt-5 flex gap-3 rounded-xl border border-line-soft bg-ink-900/70 p-4"><Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-lime" /><p className="text-[13.5px] leading-relaxed text-fg-muted">{plan.coach_note}</p></div>}
                  <p className="mt-3 text-[11px] text-fg-dim">{plan.meals[0]?.nutrition_note}. Estimates only: brands and cooking change the real values.</p>
                </Card>
                <div className="stagger space-y-4">
                  {plan.meals.map(m => (
                    <MealCard key={`${plan.id}-${m.slot}-${m.name}`} meal={m} busy={busy}
                      onRegenerate={() => act(`regen${m.slot}`, () => dietApi.regenerateMeal(plan.id, m.slot), 'Meal regenerated')}
                      onSwap={i => act(`swap${m.slot}-${i}`, () => dietApi.replaceItem(plan.id, m.slot, i), 'Food replaced')}
                      onComplete={() => act(`done${m.slot}`, () => dietApi.completeMeal(plan.id, m.slot, !m.completed), m.completed ? undefined : 'Logged to your nutrition tracker')} />
                  ))}
                </div>
              </>)}
        </div>
      </div>

      <Modal open={historyOpen} onClose={() => setHistoryOpen(false)} title="Previous meal plans" wide>
        {plans.length === 0 ? <p className="text-sm text-fg-muted">No plans yet.</p> : (
          <div className="space-y-2">
            {plans.map(p => (
              <div key={p.id} className="flex items-center gap-3 rounded-xl border border-line bg-ink-900 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{planTitle(p.title)} {p.is_saved && <Badge tone="lime" className="ml-1">Saved</Badge>}</p>
                  <Meta className="text-xs text-fg-dim" items={[shortDate(p.created_at.slice(0, 10)), `${p.totals.calories} kcal`, `P ${p.totals.protein_g} g`, `${p.meals.length} meals`]} />
                </div>
                <Button size="sm" variant="secondary" onClick={() => { setPlan(p); setHistoryOpen(false) }}>View</Button>
                <button aria-label="Delete plan" onClick={async () => { await dietApi.remove(p.id); setPlans(s => s.filter(x => x.id !== p.id)); if (plan?.id === p.id) setPlan(null) }} className="rounded-lg p-2 text-fg-dim hover:text-coral"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  )
}
