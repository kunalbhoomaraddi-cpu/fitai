import { useEffect, useState } from 'react'
import { Button, Input, Label, Notice, Segmented, Skeleton } from './ui'
import { useToast } from '../context/ToastContext'
import { profileApi } from '../services/fitai'
import type { CarbCycle, MacroPlan } from '../types'

type Mode = 'calculated' | 'own'
const SHIFTS = [[0, 'Off'], [15, '15%'], [25, '25%'], [35, '35%']] as const

/** Your own protein, carbs and fat, and lower-carb rest days. Saved on its own, separate from the profile form. */
export function MacroTargets() {
  const toast = useToast()
  const [loaded, setLoaded] = useState(false)
  const [mode, setMode] = useState<Mode>('calculated')
  const [g, setG] = useState({ protein_g: '', carbs_g: '', fat_g: '' })
  const [calc, setCalc] = useState<{ kcal: number; p: number; c: number; f: number } | null>(null)
  const [shift, setShift] = useState<(typeof SHIFTS)[number][0]>(0)
  const [cycle, setCycle] = useState<CarbCycle | null>(null)
  const [busy, setBusy] = useState(false)

  const take = (t: any) => {
    const plan: MacroPlan | undefined = t.macro_plan
    const m = t.macros
    // The calculated numbers, before your own targets or rest-day changes
    const cm = t.calculated_macros ?? { protein_g: m.protein_g, carbs_g: t.carb_cycle?.average_carbs_g ?? m.carbs_g, fat_g: m.fat_g }
    const ckcal = t.calories.calculated_target ?? (t.carb_cycle?.average_carbs_g != null ? t.calories.calorie_target + (t.carb_cycle.average_carbs_g - m.carbs_g) * 4 : t.calories.calorie_target)
    setCalc({ kcal: ckcal, p: cm.protein_g, c: cm.carbs_g, f: cm.fat_g })
    setMode(plan?.custom ? 'own' : 'calculated')
    const own = plan?.custom
    setG({ protein_g: String(own?.protein_g ?? m.protein_g), carbs_g: String(own?.carbs_g ?? t.carb_cycle?.average_carbs_g ?? m.carbs_g), fat_g: String(own?.fat_g ?? m.fat_g) })
    setShift((SHIFTS.find(([v]) => v === plan?.rest_day_carbs_pct)?.[0] ?? 0) as (typeof SHIFTS)[number][0])
    setCycle(t.carb_cycle ?? null)
  }
  useEffect(() => { profileApi.targets().then(t => { take(t); setLoaded(true) }).catch(() => setLoaded(true)) }, [])

  const n = (v: string) => Math.max(0, Math.round(parseFloat(v) || 0))
  const kcal = n(g.protein_g) * 4 + n(g.carbs_g) * 4 + n(g.fat_g) * 9
  const save = async () => {
    setBusy(true)
    try {
      const t = await profileApi.setMacros({ custom: mode === 'own' ? { protein_g: n(g.protein_g), carbs_g: n(g.carbs_g), fat_g: n(g.fat_g) } : null, rest_day_carbs_pct: shift })
      take(t); toast('success', 'Targets saved', `Today: ${t.calories.calorie_target.toLocaleString()} kcal, ${t.macros.protein_g} g protein.`)
    } catch (e) { toast('error', 'Could not save', (e as Error).message) } finally { setBusy(false) }
  }
  if (!loaded) return <Skeleton className="h-48" />
  return (
    <div className="space-y-5">
      <div>
        <Label>Daily targets</Label>
        <Segmented size="sm" options={[['calculated', 'Calculated for me'], ['own', 'My own']] as const} value={mode} onChange={setMode} />
        {mode === 'calculated' && calc && <p className="mt-2 text-[12.5px] text-fg-dim">Worked out from your profile: {calc.kcal.toLocaleString()} kcal, {calc.p} g protein, {calc.c} g carbs, {calc.f} g fat.</p>}
      </div>
      {mode === 'own' && (
        <div>
          <div className="grid grid-cols-3 gap-2">
            {([['protein_g', 'Protein'], ['carbs_g', 'Carbs'], ['fat_g', 'Fat']] as const).map(([k, l]) => (
              <div key={k}><Label htmlFor={`mt-${k}`}>{`${l} (g)`}</Label><Input id={`mt-${k}`} inputMode="numeric" value={g[k]} onChange={e => setG({ ...g, [k]: e.target.value.replace(/[^\d.]/g, '') })} /></div>
            ))}
          </div>
          <p className="mt-2 text-[13px] tabular-nums text-fg-muted">= <b className="text-fg">{kcal.toLocaleString()} kcal</b> a day{calc ? ` (calculated: ${calc.kcal.toLocaleString()})` : ''}</p>
          {kcal > 0 && kcal < 1200 && <p className="mt-1 text-[12.5px] text-coral">FitAI won't go under 1,200 kcal a day. Eating less than that is best done with a doctor or dietitian.</p>}
          <p className="mt-1 text-[12px] text-fg-dim">Your own targets replace the calculated and adaptive ones until you switch back.</p>
        </div>
      )}
      <div>
        <Label hint="Carb cycling">Fewer carbs on rest days</Label>
        <Segmented size="sm" options={SHIFTS} value={shift} onChange={setShift} />
        <p className="mt-2 text-[12.5px] text-fg-dim">Rest days get fewer carbs and training days get them back, so your weekly total stays the same. Training days are the days in your workout plan, plus any day you finish a workout.</p>
        {cycle?.needs_plan && <div className="mt-2"><Notice tone="warn">Make a workout plan first, so FitAI knows your training days.</Notice></div>}
        {cycle?.training_carbs_g != null && (
          <p className="mt-2 text-[13px] text-fg-muted">Training days ({cycle.training_days?.join(', ')}): <b className="tabular-nums text-fg">{cycle.training_carbs_g} g</b> carbs. Rest days: <b className="tabular-nums text-fg">{cycle.rest_carbs_g} g</b>.</p>
        )}
      </div>
      <Button onClick={save} loading={busy} disabled={mode === 'own' && kcal < 1200}>Save targets</Button>
    </div>
  )
}
