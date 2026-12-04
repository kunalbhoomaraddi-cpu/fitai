import clsx from 'clsx'
import { Check, ChefHat, ChevronDown, RefreshCw, Repeat2 } from 'lucide-react'
import { useState } from 'react'
import { Badge, Button, Card, Meta, Photo } from '../ui'
import type { Meal } from '../../types'

/** One meal of a plan: photo, foods (each swappable), preparation, mark as eaten, regenerate. */
export function MealCard({ meal, onRegenerate, onSwap, onComplete, busy }: { meal: Meal; onRegenerate: () => void; onSwap: (i: number) => void; onComplete: () => void; busy: string | null }) {
  const [openSteps, setOpenSteps] = useState(false)
  const t = meal.totals
  return (
    <Card hover className={clsx('group overflow-hidden', meal.completed && 'border-lime/40')}>
      <div className="grid sm:grid-cols-[220px_1fr]">
        <div className="relative">
          <Photo name={meal.image} fallback={`${meal.meal_type}-generic`} alt={meal.name} className="h-44 sm:h-full" overlay />
          <div className="absolute left-3 top-3 flex gap-1.5"><Badge tone="neutral" className="!bg-ink-950/80">{meal.label}</Badge></div>
          {meal.completed && <div className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full bg-lime text-ink-950"><Check className="h-4 w-4" /></div>}
          <div className="score absolute bottom-3 left-3 text-[34px]">{t.calories}<span className="ml-1 font-sans text-xs font-medium tracking-normal text-fg-muted">kcal</span></div>
        </div>
        <div className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className="text-[17px] font-semibold leading-snug">{meal.name}</h3>
            <Badge tone={meal.nutrition_source === 'ai_estimate' ? 'amber' : 'moss'}>{meal.nutrition_source === 'ai_estimate' ? 'AI estimate' : 'From food database'}</Badge>
          </div>
          <div className="mt-2 flex flex-wrap gap-2 text-xs">
            <span className="rounded-md bg-lime/10 px-2 py-0.5 text-lime">P {t.protein_g} g</span>
            <span className="rounded-md bg-sky/10 px-2 py-0.5 text-sky">C {t.carbs_g} g</span>
            <span className="rounded-md bg-amber/10 px-2 py-0.5 text-amber">F {t.fat_g} g</span>
          </div>
          <div className="mt-4 divide-y divide-line-soft rounded-xl border border-line-soft">
            {meal.items.map((it, i) => (
              <div key={i} className="flex items-center gap-2 py-2 pl-3 pr-1 text-sm sm:gap-3 sm:px-3 sm:text-[13px]">
                <div className="min-w-0 flex-1"><p className="line-clamp-2 leading-snug text-fg sm:truncate">{it.name}</p><Meta className="text-xs text-fg-dim sm:text-[11.5px]" items={[`${it.grams} g`, `${it.calories} kcal`, `P ${it.protein_g}`, `C ${it.carbs_g}`, `F ${it.fat_g}`]} /></div>
                {it.food_key && <button onClick={() => onSwap(i)} disabled={!!busy} title="Replace this food" aria-label={`Replace ${it.name}`}
                  className="flex min-h-10 shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[13px] text-fg-muted transition hover:bg-white/5 hover:text-lime disabled:opacity-40 sm:min-h-0 sm:px-2 sm:text-[11px]">
                  {busy === `swap${meal.slot}-${i}` ? <RefreshCw className="h-3 w-3 animate-spin" /> : <Repeat2 className="h-3 w-3" />}Swap</button>}
              </div>
            ))}
          </div>
          <button onClick={() => setOpenSteps(o => !o)} aria-expanded={openSteps} className="mt-1 flex min-h-10 items-center gap-1.5 text-[13px] font-medium text-fg-muted hover:text-fg sm:mt-3 sm:min-h-0 sm:text-xs">
            <ChefHat className="h-3.5 w-3.5" />Preparation<ChevronDown className={clsx('h-3.5 w-3.5 transition', openSteps && 'rotate-180')} />
          </button>
          {openSteps && <p className="mt-2 animate-fade-in text-[13px] leading-relaxed text-fg-muted">{meal.instructions}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="sm" variant={meal.completed ? 'secondary' : 'primary'} onClick={onComplete} loading={busy === `done${meal.slot}`} icon={<Check className="h-3.5 w-3.5" />}>{meal.completed ? 'Eaten (undo)' : 'Mark as eaten'}</Button>
            <Button size="sm" variant="ghost" onClick={onRegenerate} loading={busy === `regen${meal.slot}`} icon={<RefreshCw className="h-3.5 w-3.5" />}>Regenerate</Button>
          </div>
        </div>
      </div>
    </Card>
  )
}
